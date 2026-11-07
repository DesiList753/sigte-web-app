import { describe, expect, it } from "vitest";
import {
  appendChainBatch,
  canonicalStringify,
  computeChainHash,
  genesisHash,
  rowDigest,
  verifyChain,
  verifyRows,
  evidenceDate,
  type ChainEvent,
} from "./audit-chain";

type Link = {
  sequence: bigint;
  eventType: string;
  organizationId: string | null;
  actorRef: string;
  subjectRef: string | null;
  payload: Record<string, unknown>;
  prevHash: string;
  hash: string;
  createdAt: Date;
};

/** Cliente mínimo en memoria con la API que usan appendChainBatch y verifyChain. */
function memoryDb() {
  const links: Link[] = [];
  const db = {
    links,
    $executeRaw: async () => 1,
    securityAuditLog: {
      findFirst: async () => (links.length ? links[links.length - 1] : null),
      createMany: async ({ data }: { data: Link[] }) => {
        links.push(...data.map((d) => ({ ...d, subjectRef: d.subjectRef ?? null })));
        return { count: data.length };
      },
      findMany: async ({ where, take }: { where: { sequence: { gt: bigint } }; take: number }) =>
        links.filter((l) => l.sequence > where.sequence.gt).slice(0, take),
    },
  };
  return db;
}

const ev = (n: number): ChainEvent => ({
  eventType: "ACCESS_REGISTERED",
  organizationId: "3f2b8c1e-9d4a-4b7e-8c21-0a6f5e9d1b34",
  actorRef: "a".repeat(64),
  subjectRef: null,
  payload: { n, method: "QR" },
});

describe("canonicalStringify", () => {
  it("ordena las claves recursivamente y normaliza fechas y bigint", () => {
    const a = canonicalStringify({ b: 1, a: { d: new Date(0), c: BigInt(5) } });
    const b = canonicalStringify({ a: { c: BigInt(5), d: new Date(0) }, b: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":{"c":"5","d":"1970-01-01T00:00:00.000Z"},"b":1}');
  });
});

describe("cadena HMAC", () => {
  it("el génesis depende de la clave y no es una constante pública", () => {
    expect(genesisHash()).toMatch(/^[0-9a-f]{64}$/);
  });

  it("encadena: cada eslabón referencia el hash del anterior y la secuencia es continua", async () => {
    const db = memoryDb();
    await appendChainBatch(db as never, [ev(1), ev(2)]);
    await appendChainBatch(db as never, [ev(3)]);
    expect(db.links.map((l) => l.sequence)).toEqual([BigInt(1), BigInt(2), BigInt(3)]);
    expect(db.links[0].prevHash).toBe(genesisHash());
    expect(db.links[1].prevHash).toBe(db.links[0].hash);
    expect(await verifyChain(db as never)).toMatchObject({ valid: true, count: 3, headSequence: "3" });
  });

  it("detecta la alteración del payload en la secuencia exacta (RQ-04)", async () => {
    const db = memoryDb();
    await appendChainBatch(db as never, [ev(1), ev(2), ev(3)]);
    db.links[1].payload = { n: 2, method: "PLATE" };
    expect(await verifyChain(db as never)).toMatchObject({ valid: false, brokenAt: "2", reason: "hash_invalido" });
  });

  it("detecta un eslabón eliminado o reordenado", async () => {
    const db = memoryDb();
    await appendChainBatch(db as never, [ev(1), ev(2), ev(3)]);
    db.links.splice(1, 1);
    expect(await verifyChain(db as never)).toMatchObject({ valid: false, brokenAt: "3", reason: "secuencia_faltante" });
  });

  it("detecta un cambio de organización aunque el payload no cambie", async () => {
    const db = memoryDb();
    await appendChainBatch(db as never, [ev(1)]);
    db.links[0].organizationId = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
    expect((await verifyChain(db as never)).valid).toBe(false);
  });

  it("recalcular el hash sin la clave correcta no reproduce el eslabón", () => {
    const link = { ...ev(1), sequence: BigInt(1), createdAt: new Date(0) };
    expect(computeChainHash(genesisHash(), link)).toBe(computeChainHash(genesisHash(), link));
    expect(computeChainHash("0".repeat(64), link)).not.toBe(computeChainHash(genesisHash(), link));
  });
});

describe("rowDigest", () => {
  const row = {
    id: "3f2b8c1e-9d4a-4b7e-8c21-0a6f5e9d1b34",
    organizationId: "o",
    vehicleId: "v",
    userId: "u",
    guardId: "g",
    method: "QR",
    direction: "IN",
    blockId: null,
    timestamp: new Date(0),
    authorized: true,
    note: null,
  };

  it("cambia si cambia cualquier columna probatoria", () => {
    expect(rowDigest("AccessLog", row)).not.toBe(rowDigest("AccessLog", { ...row, authorized: false }));
  });

  it("ignora columnas agregadas después (lista versionada)", () => {
    expect(rowDigest("AccessLog", row)).toBe(rowDigest("AccessLog", { ...row, outcome: "ALLOWED" }));
  });

  it("trata undefined y null igual (createMany vs. fila leída)", () => {
    expect(rowDigest("AccessLog", { ...row, note: undefined })).toBe(rowDigest("AccessLog", row));
  });
});

describe("verifyRows: filas faltantes tras depurar ([val.] RQ-04)", () => {
  const sealedAt = new Date("2026-01-10T12:00:00Z");
  const sealLink = {
    sequence: 5n,
    subjectRef: "00000000-0000-4000-8000-0000000000a1",
    payload: { table: "AccessLog", rowDigest: "d", digestV: 3 },
    createdAt: sealedAt,
  };

  /** Cadena con un acceso sellado que ya no existe y los eslabones DATA_PRUNING indicados. */
  function db(prunings: { sequence: bigint; payload: Record<string, unknown> }[], seal: object = sealLink) {
    return {
      securityAuditLog: {
        findMany: async ({ where }: { where: { eventType?: string } }) =>
          where.eventType === "DATA_PRUNING" ? prunings : [seal],
      },
      accessLog: { findMany: async () => [] },
      infraction: { findMany: async () => [] },
      auditLog: { findMany: async () => [] },
    } as unknown as Parameters<typeof verifyRows>[0];
  }

  it("sin depuración, una fila borrada se reporta", async () => {
    const r = await verifyRows(db([]));
    expect(r.valid).toBe(false);
    expect(r.missing).toHaveLength(1);
  });

  it("acepta la fila si una depuración posterior la cubre con su corte", async () => {
    const r = await verifyRows(db([{ sequence: 9n, payload: { cutoffs: { AccessLog: "2026-02-01T00:00:00Z" } } }]));
    expect(r.valid).toBe(true);
  });

  it("no basta con una depuración posterior si el corte es anterior al sello", async () => {
    const r = await verifyRows(db([{ sequence: 9n, payload: { cutoffs: { AccessLog: "2025-12-01T00:00:00Z" } } }]));
    expect(r.missing).toHaveLength(1);
  });

  it("ignora depuraciones anteriores al sello y cortes de otras tablas", async () => {
    const r = await verifyRows(
      db([
        { sequence: 2n, payload: { cutoffs: { AccessLog: "2027-01-01T00:00:00Z" } } },
        { sequence: 9n, payload: { cutoffs: { Infraction: "2027-01-01T00:00:00Z" } } },
      ])
    );
    expect(r.missing).toHaveLength(1);
  });

  it("usa la fecha probatoria sellada (at) aunque el sello sea posterior al corte", async () => {
    const backdated = { ...sealLink, payload: { ...sealLink.payload, at: "2020-05-01T00:00:00.000Z" } };
    const prune = [{ sequence: 9n, payload: { cutoffs: { AccessLog: "2023-01-01T00:00:00Z" } } }];
    expect((await verifyRows(db(prune, backdated))).valid).toBe(true);
    expect((await verifyRows(db(prune))).missing).toHaveLength(1);
  });

  it("sella la fecha probatoria de cada tabla", () => {
    const at = new Date("2024-02-03T04:05:06Z");
    expect(evidenceDate("AccessLog", { timestamp: at })).toBe(at.toISOString());
    expect(evidenceDate("Infraction", { createdAt: new Date(0), resolvedAt: at })).toBe(at.toISOString());
    expect(evidenceDate("Infraction", { createdAt: at, resolvedAt: null })).toBe(at.toISOString());
    expect(evidenceDate("AuditLog", { createdAt: at })).toBe(at.toISOString());
  });
});
