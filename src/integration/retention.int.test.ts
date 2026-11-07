import { describe, expect, it, beforeAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { verifyChain, verifyRows } from "@/lib/audit-chain";
import { sealAccess, sealInfraction } from "@/lib/audit";
import { rutData } from "@/lib/pii";
import { runRetention } from "@/lib/retention";
import { formatRut, isValidRut } from "@/lib/rut";
import { POST } from "@/app/api/access/route";
import { asMember, createMember, createOrg, createVehicle, params } from "./helpers";

const YEAR = 365 * 86_400_000;
const PLATE = "RTNC33";
/** RUT válido y distinto en cada ejecución (rutIndex es único). */
function randomRut() {
  const body = String(10_000_000 + Math.floor(Math.random() * 15_000_000));
  const dv = [..."0123456789K"].find((d) => isValidRut(body + d))!;
  return formatRut(body + dv);
}
const RUT = randomRut();

/**
 * RQ-10 / RT-05: la depuración borra lo que superó la retención (y nada más),
 * convive con los triggers y deja la cadena verificable; un volcado de la base
 * no contiene patentes ni RUT en claro.
 */
describe("RQ-10 · depuración y ausencia de datos en claro (Postgres real)", () => {
  let oldAccess: string, recentAccess: string, oldClosed: string, oldOpen: string;

  beforeAll(async () => {
    const org = await createOrg();
    const guard = await createMember(org.id, "GUARD");
    const driver = await createMember(org.id, "USER");
    await prisma.user.update({ where: { id: driver.id }, data: rutData(driver.id, RUT) });
    const v = await createVehicle(org.id, driver.id, PLATE);

    // Registros sintéticos antiguos, sellados como los reales (en su transacción).
    const old = new Date(Date.now() - 4 * YEAR);
    const sealed = await prisma.$transaction(async (tx) => {
      const a = await tx.accessLog.create({
        data: { organizationId: org.id, vehicleId: v.id, userId: driver.id, guardId: guard.id, method: "PLATE", direction: "IN", timestamp: old },
      });
      await sealAccess(tx, a, { actorRef: "seed" });
      const closed = await tx.infraction.create({
        data: { organizationId: org.id, vehicleId: v.id, guardId: guard.id, type: "OTHER", description: "antigua cerrada", status: "RESOLVED", createdAt: old, resolvedAt: old },
      });
      await sealInfraction(tx, closed, "INFRACTION_CREATED", guard.id);
      const open = await tx.infraction.create({
        data: { organizationId: org.id, vehicleId: v.id, guardId: guard.id, type: "OTHER", description: "antigua abierta", createdAt: old },
      });
      await sealInfraction(tx, open, "INFRACTION_CREATED", guard.id);
      return { a: a.id, closed: closed.id, open: open.id };
    });
    oldAccess = sealed.a;
    oldClosed = sealed.closed;
    oldOpen = sealed.open;

    const res = await POST(await asMember(guard, "GUARD", org.id, "/api/access", { body: { method: "PLATE", plate: PLATE, direction: "OUT" } }), params({}));
    expect(res.status).toBe(201);
    recentAccess = (await res.json()).log.id;
  });

  it("dryRun informa sin borrar ni sellar", async () => {
    const before = await prisma.securityAuditLog.count();
    const r = await runRetention(prisma, { dryRun: true });
    expect(r.purged.accessLogs).toBeGreaterThanOrEqual(1);
    expect(await prisma.accessLog.count({ where: { id: oldAccess } })).toBe(1);
    expect(await prisma.securityAuditLog.count()).toBe(before);
  });

  it("borra lo vencido (como sigte_app, pasando por los triggers), conserva lo vigente y lo abierto", async () => {
    const r = await runRetention(prisma);
    expect(r.partial).toBe(false);
    expect(await prisma.accessLog.count({ where: { id: oldAccess } })).toBe(0);
    expect(await prisma.infraction.count({ where: { id: oldClosed } })).toBe(0);
    expect(await prisma.accessLog.count({ where: { id: recentAccess } })).toBe(1);
    expect(await prisma.infraction.count({ where: { id: oldOpen } })).toBe(1);
  });

  it("tras depurar, la cadena verifica y las filas depuradas no cuentan como faltantes", async () => {
    expect((await verifyChain(prisma)).valid).toBe(true);
    const rows = await verifyRows(prisma);
    const missing = rows.missing.map((m) => m.id);
    expect(missing).not.toContain(oldAccess);
    expect(missing).not.toContain(oldClosed);
  });

  it("ninguna tabla contiene la patente ni el RUT en texto claro (equivalente a pg_dump + grep)", async () => {
    const tables = await prisma.$queryRawUnsafe<{ tablename: string }[]>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
    );
    const needles = [PLATE, RUT, RUT.replace(/\D/g, "")];
    for (const { tablename } of tables) {
      for (const needle of needles) {
        const [{ n }] = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
          `SELECT count(*) AS n FROM "${tablename}" t WHERE t::text ILIKE $1`,
          `%${needle}%`
        );
        expect({ table: tablename, needle, n: Number(n) }).toEqual({ table: tablename, needle, n: 0 });
      }
    }
  });
});
