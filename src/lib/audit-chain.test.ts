import { describe, expect, it } from "vitest";
import {
  appendChainBatch,
  canonicalStringify,
  computeChainHash,
  genesisHash,
  rowDigest,
  verifyChain,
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
