import { describe, expect, it, beforeAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { verifyChain, verifyRows } from "@/lib/audit-chain";
import { POST } from "@/app/api/access/route";
import { POST as VERIFY } from "@/app/api/platform/audit/verify/route";
import { asMember, asPlatform, createMember, createOrg, createVehicle, owner, params } from "./helpers";

/**
 * RQ-04 / RT-06: la app (sigte_app) no puede alterar las bitácoras, y si el
 * propietario desactiva los triggers y modifica o borra una fila, el
 * verificador lo detecta y apunta a la secuencia exacta.
 */
describe("RQ-04 · bitácoras append-only y cadena HMAC (Postgres real)", () => {
  let accessId: string;

  beforeAll(async () => {
    const org = await createOrg();
    const guard = await createMember(org.id, "GUARD");
    const driver = await createMember(org.id, "USER");
    await createVehicle(org.id, driver.id, "CHNA22");
    const res = await POST(await asMember(guard, "GUARD", org.id, "/api/access", { body: { method: "PLATE", plate: "CHNA22", direction: "IN" } }), params({}));
    expect(res.status).toBe(201);
    accessId = (await res.json()).log.id;
  });

  it("como sigte_app: UPDATE y TRUNCATE sin permiso; DELETE dentro de la retención, rechazado por trigger", async () => {
    await expect(prisma.$executeRawUnsafe(`UPDATE "AccessLog" SET note = 'x' WHERE id = '${accessId}'`)).rejects.toThrow(/permission denied/);
    await expect(prisma.$executeRawUnsafe(`TRUNCATE "AccessLog"`)).rejects.toThrow(/permission denied/);
    await expect(prisma.$executeRawUnsafe(`DELETE FROM "AccessLog" WHERE id = '${accessId}'`)).rejects.toThrow(/retención/);
    await expect(prisma.$executeRawUnsafe(`UPDATE "SecurityAuditLog" SET hash = 'x'`)).rejects.toThrow(/permission denied/);
  });

  it("la cadena y los digests verifican antes del ataque", async () => {
    expect((await verifyChain(prisma)).valid).toBe(true);
    expect((await verifyRows(prisma)).valid).toBe(true);
  });

  it("propietario con triggers desactivados modifica una fila → mismatch; la borra → missing", async () => {
    const [{ original }] = await owner.$queryRawUnsafe<{ original: string }[]>(
      `SELECT row_to_json(a)::text AS original FROM "AccessLog" a WHERE id = '${accessId}'`
    );
    await owner.$executeRawUnsafe(`ALTER TABLE "AccessLog" DISABLE TRIGGER accesslog_guard`);
    try {
      await owner.$executeRawUnsafe(`UPDATE "AccessLog" SET direction = 'OUT' WHERE id = '${accessId}'`);
      const tampered = await verifyRows(prisma);
      expect(tampered.mismatches.map((m) => m.id)).toContain(accessId);
      await owner.$executeRawUnsafe(`DELETE FROM "AccessLog" WHERE id = '${accessId}'`);
      const deleted = await verifyRows(prisma);
      expect(deleted.missing.map((m) => m.id)).toContain(accessId);
    } finally {
      // Deja la base como estaba para las siguientes ejecuciones.
      await owner.$executeRawUnsafe(`DELETE FROM "AccessLog" WHERE id = '${accessId}'`);
      await owner.$executeRawUnsafe(`INSERT INTO "AccessLog" SELECT * FROM json_populate_record(NULL::"AccessLog", $1::json)`, original);
      await owner.$executeRawUnsafe(`ALTER TABLE "AccessLog" ENABLE TRIGGER accesslog_guard`);
    }
    expect((await verifyRows(prisma)).mismatches.map((m) => m.id)).not.toContain(accessId);
  });

  it("propietario altera un eslabón → verifyChain reporta la secuencia exacta", async () => {
    const link = await prisma.securityAuditLog.findFirst({ where: { subjectRef: accessId }, orderBy: { sequence: "desc" } });
    expect(link).not.toBeNull();
    const [{ payload }] = await owner.$queryRawUnsafe<{ payload: string }[]>(
      `SELECT payload::text AS payload FROM "SecurityAuditLog" WHERE sequence = ${link!.sequence}`
    );
    await owner.$executeRawUnsafe(`ALTER TABLE "SecurityAuditLog" DISABLE TRIGGER sal_no_update_delete`);
    try {
      await owner.$executeRawUnsafe(`UPDATE "SecurityAuditLog" SET payload = jsonb_set(payload, '{direction}', '"OUT"') WHERE sequence = ${link!.sequence}`);
      const r = await verifyChain(prisma);
      expect(r.valid).toBe(false);
      expect(r.brokenAt).toBe(link!.sequence.toString());
    } finally {
      await owner.$executeRawUnsafe(`UPDATE "SecurityAuditLog" SET payload = $1::jsonb WHERE sequence = ${link!.sequence}`, payload);
      await owner.$executeRawUnsafe(`ALTER TABLE "SecurityAuditLog" ENABLE TRIGGER sal_no_update_delete`);
    }
    expect((await verifyChain(prisma)).valid).toBe(true);
  });

  it("POST /api/platform/audit/verify (SUPER_ADMIN) verifica y sella el eslabón CHAIN_VERIFIED", async () => {
    const res = await VERIFY(await asPlatform("/api/platform/audit/verify", { method: "POST" }), params({}));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status.valid).toBe(true);
    expect(body.chain.valid).toBe(true);
    expect(body.rows.valid).toBe(true);
    const last = await prisma.securityAuditLog.findFirst({ orderBy: { sequence: "desc" } });
    expect(last?.eventType).toBe("CHAIN_VERIFIED");
  });
});
