import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { BATCH, retentionCutoffs, runRetention } from "./retention";
import { isCronRequest } from "./cron-auth";

/** Modelo con `n` filas vencidas: findMany entrega lotes y deleteMany las consume. */
function model(n = 0, order?: string[], name?: string) {
  let left = n;
  return {
    count: vi.fn(async () => left),
    findMany: vi.fn(async ({ take }: { take: number }) =>
      Array.from({ length: Math.min(take, left) }, (_, i) => ({ id: `${name}-${i}` }))
    ),
    deleteMany: vi.fn(async ({ where }: { where: { id?: { in: string[] } } }) => {
      if (name && order) order.push(name);
      const removed = where.id ? where.id.in.length : left;
      left -= removed;
      return { count: removed };
    }),
  };
}

function db(rows: Partial<Record<string, number>> = {}) {
  const order: string[] = [];
  const names = ["accessLog", "infraction", "auditLog", "vehicle", "parkingBlock", "usedNonce", "rateLimitCounter", "securityEvent", "notification", "passwordResetToken"];
  const fake: Record<string, unknown> = Object.fromEntries(names.map((n) => [n, model(rows[n] ?? 0, order, n)]));
  const links: { eventType: string; payload: Record<string, unknown> }[] = [];
  fake.securityAuditLog = {
    findFirst: vi.fn(async () => null),
    createMany: vi.fn(async ({ data }: { data: typeof links }) => {
      links.push(...data);
      return { count: data.length };
    }),
  };
  fake.$executeRaw = vi.fn(async () => 1);
  fake.$transaction = vi.fn(async (fn: (tx: unknown) => unknown) => fn(fake));
  return { fake: fake as never, order, links };
}

describe("runRetention (Fase 10)", () => {
  it("dryRun solo cuenta: no borra ni sella", async () => {
    const { fake, links } = db({ accessLog: 7, securityEvent: 2 });
    const r = await runRetention(fake, { dryRun: true });
    expect(r.purged).toMatchObject({ accessLogs: 7, securityEvents: 2 });
    expect(links).toHaveLength(0);
  });

  it("borra por lotes, bitácoras antes que vehículos y bloques, y sella DATA_PRUNING con los cortes", async () => {
    const { fake, order, links } = db({ accessLog: BATCH + 3, infraction: 1, vehicle: 2, parkingBlock: 1 });
    const r = await runRetention(fake);
    expect(r.purged).toMatchObject({ accessLogs: BATCH + 3, infractions: 1, vehicles: 2, blocks: 1 });
    expect(order.indexOf("accessLog")).toBeLessThan(order.indexOf("vehicle"));
    expect(order.indexOf("infraction")).toBeLessThan(order.indexOf("vehicle"));
    expect(order.filter((n) => n === "accessLog")).toHaveLength(2);
    expect(links).toHaveLength(1);
    expect(links[0].eventType).toBe("DATA_PRUNING");
    expect(links[0].payload).toMatchObject({ partial: false, cutoffs: { AccessLog: r.cutoff, Infraction: r.cutoff, AuditLog: r.cutoff } });
  });

  it("con el presupuesto agotado, corta y marca partial", async () => {
    const { fake, links } = db({ accessLog: 3 });
    const r = await runRetention(fake, { budgetMs: -1 });
    expect(r.partial).toBe(true);
    expect(links[0].payload).toMatchObject({ partial: true });
  });

  it("el corte largo es de 3 años (con margen) y el corto de 1 año", () => {
    const now = new Date("2026-11-07T12:00:00Z");
    const c = retentionCutoffs(now);
    expect(c.longTerm.getTime()).toBeLessThan(new Date("2023-11-07T12:00:00Z").getTime());
    expect(c.longTerm.getTime()).toBeGreaterThan(new Date("2023-11-07T10:00:00Z").getTime());
    expect(c.shortTerm.toISOString()).toBe("2025-11-07T12:00:00.000Z");
  });
});

describe("isCronRequest", () => {
  const req = (auth?: string) => new NextRequest("http://localhost/api/cron/pruning", { headers: auth ? { authorization: auth } : {} });

  it("exige Bearer CRON_SECRET y falla cerrado sin secreto", () => {
    vi.stubEnv("CRON_SECRET", "");
    expect(isCronRequest(req("Bearer "))).toBe(false);
    vi.stubEnv("CRON_SECRET", "s3cr3t-de-prueba");
    expect(isCronRequest(req("Bearer s3cr3t-de-prueba"))).toBe(true);
    expect(isCronRequest(req("Bearer otro"))).toBe(false);
    expect(isCronRequest(req())).toBe(false);
    vi.unstubAllEnvs();
  });
});
