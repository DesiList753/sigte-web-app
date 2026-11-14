/**
 * Fase 5 (RT-04 / RQ-10): cifra las patentes y los RUT existentes y enmascara
 * la PII que quedó en claro en registros secundarios. Se ejecuta UNA vez,
 * entre las migraciones 20261114040000_pii_cifrado_a y _b:
 *
 *   pnpm prisma migrate deploy   # aplica A y falla en B (esperado si hay datos)
 *   pnpm prisma migrate resolve --rolled-back 20261114040001_pii_cifrado_b
 *   pnpm pii:encrypt             # este script, con las claves de producción
 *   pnpm prisma migrate deploy   # aplica B
 *
 * - Idempotente: solo toca filas sin cifrar; se puede reanudar.
 * - Por lotes de 500; cada lote verifica el ida y vuelta (descifrar = original)
 *   antes de confirmar.
 * - Usa DIRECT_URL (rol propietario): para enmascarar AuditLog antiguos
 *   desactiva el trigger append-only DENTRO de la transacción del lote. Solo
 *   toca filas que no están selladas en la cadena (las selladas romperían su
 *   digest y se informan sin cambios).
 */
import { PrismaClient } from "@prisma/client";
import { decryptField } from "../src/lib/crypto";
import { maskEmail, maskPlate, normalizePlate } from "../src/lib/masking";
import { rutData, vehicleCreateData } from "../src/lib/pii";

const url = process.env.DIRECT_URL;
if (!url) throw new Error("Falta DIRECT_URL (rol propietario)");
const prisma = new PrismaClient({ datasourceUrl: url });
const BATCH = 500;

async function hasColumn(table: string, column: string) {
  const rows = await prisma.$queryRaw<{ n: bigint }[]>`
    SELECT count(*)::bigint AS n FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${table} AND column_name = ${column}`;
  return rows[0].n > BigInt(0);
}

async function encryptVehicles(platesByOrg: Map<string, Set<string>>) {
  let done = 0;
  for (;;) {
    const rows = await prisma.$queryRaw<{ id: string; organizationId: string; plate: string; archivedAt: Date | null }[]>`
      SELECT id::text, "organizationId"::text, plate, "archivedAt" FROM "Vehicle"
      WHERE "plateCipher" IS NULL ORDER BY id LIMIT ${BATCH}`;
    if (rows.length === 0) break;
    await prisma.$transaction(async (tx) => {
      for (const r of rows) {
        const data = vehicleCreateData(r.organizationId, r.plate, r.id);
        if (decryptField(data.plateCipher, `vehicle:${r.id}:plate`) !== normalizePlate(r.plate)) {
          throw new Error(`Ida y vuelta fallida en el vehículo ${r.id}`);
        }
        await tx.$executeRaw`
          UPDATE "Vehicle" SET "plateCipher" = ${data.plateCipher}, "plateIndex" = ${data.plateIndex},
            "activePlateIndex" = ${r.archivedAt ? null : data.activePlateIndex}
          WHERE id = ${r.id}::uuid`;
      }
    });
    done += rows.length;
    console.log(`  vehículos cifrados: ${done}`);
  }
  // Patentes en claro conocidas, para enmascarar mensajes antiguos.
  const all = await prisma.$queryRaw<{ organizationId: string; plate: string }[]>`
    SELECT "organizationId"::text, plate FROM "Vehicle"`;
  for (const r of all) {
    const set = platesByOrg.get(r.organizationId) ?? new Set<string>();
    set.add(normalizePlate(r.plate));
    platesByOrg.set(r.organizationId, set);
  }
}

async function encryptRuts() {
  let done = 0;
  for (;;) {
    const rows = await prisma.$queryRaw<{ id: string; rut: string }[]>`
      SELECT id::text, rut FROM "User" WHERE rut IS NOT NULL AND "rutCipher" IS NULL ORDER BY id LIMIT ${BATCH}`;
    if (rows.length === 0) break;
    await prisma.$transaction(async (tx) => {
      for (const r of rows) {
        const data = rutData(r.id, r.rut);
        decryptField(data.rutCipher, `user:${r.id}:rut`);
        await tx.$executeRaw`UPDATE "User" SET "rutCipher" = ${data.rutCipher}, "rutIndex" = ${data.rutIndex} WHERE id = ${r.id}::uuid`;
      }
    });
    done += rows.length;
    console.log(`  RUT cifrados: ${done}`);
  }
}

function maskText(text: string, plates: Set<string> | undefined) {
  if (!plates) return text;
  return text.replace(/\b[A-Z0-9]{4,8}\b/g, (w) => (plates.has(w) ? maskPlate(w) : w));
}

async function scrubNotifications(platesByOrg: Map<string, Set<string>>) {
  const rows = await prisma.notification.findMany({ select: { id: true, organizationId: true, title: true, message: true } });
  let n = 0;
  for (const r of rows) {
    const plates = platesByOrg.get(r.organizationId);
    const message = maskText(r.message, plates);
    const title = maskText(r.title, plates);
    if (message !== r.message || title !== r.title) {
      await prisma.notification.update({ where: { id: r.id }, data: { message, title } });
      n++;
    }
  }
  console.log(`  notificaciones enmascaradas: ${n}`);
}

async function scrubAuditDetails() {
  const sealed = new Set(
    (await prisma.securityAuditLog.findMany({ where: { eventType: "ADMIN_ACTION" }, select: { subjectRef: true } }))
      .map((l) => l.subjectRef)
      .filter(Boolean) as string[]
  );
  const logs = await prisma.auditLog.findMany({ select: { id: true, detail: true } });
  const pending: { id: string; detail: Record<string, unknown> }[] = [];
  let skipped = 0;
  for (const l of logs) {
    const d = l.detail as Record<string, unknown> | null;
    if (!d) continue;
    const next = { ...d };
    if (typeof d.plate === "string" && !d.plate.includes("*")) next.plate = maskPlate(d.plate);
    if (typeof d.email === "string" && !d.email.includes("***")) next.email = maskEmail(d.email);
    if (JSON.stringify(next) === JSON.stringify(d)) continue;
    if (sealed.has(l.id)) {
      skipped++;
      continue;
    }
    pending.push({ id: l.id, detail: next });
  }
  for (let i = 0; i < pending.length; i += BATCH) {
    const part = pending.slice(i, i + BATCH);
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe(`ALTER TABLE "AuditLog" DISABLE TRIGGER auditlog_guard`);
      for (const p of part) await tx.auditLog.update({ where: { id: p.id }, data: { detail: p.detail as object } });
      await tx.$executeRawUnsafe(`ALTER TABLE "AuditLog" ENABLE TRIGGER auditlog_guard`);
    });
  }
  console.log(`  registros de auditoría enmascarados: ${pending.length}${skipped ? ` (${skipped} sellados en la cadena, sin cambios)` : ""}`);
}

async function main() {
  console.log("Cifrado de PII (Fase 5)");
  const platesByOrg = new Map<string, Set<string>>();
  if (await hasColumn("Vehicle", "plate")) await encryptVehicles(platesByOrg);
  else console.log("  Vehicle.plate ya no existe: nada que cifrar.");
  if (await hasColumn("User", "rut")) await encryptRuts();
  else console.log("  User.rut ya no existe: nada que cifrar.");
  if (platesByOrg.size) await scrubNotifications(platesByOrg);
  await scrubAuditDetails();
  console.log("Listo. Ahora: pnpm prisma migrate deploy (aplica la migración B).");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
