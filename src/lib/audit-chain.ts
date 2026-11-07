import { createHash, createHmac, timingSafeEqual } from "crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { key } from "./keys";

/**
 * Cadena de auditoría global (RT-06 / RQ-04).
 *
 *   H_n = HMAC-SHA256(K_audit, canonical(D_n) ‖ "|" ‖ H_{n-1})
 *   H_0 = HMAC-SHA256(K_audit, "SIGTE-GENESIS-v1")
 *
 * D_n incluye la secuencia, el tipo de evento, la organización, el actor
 * seudónimo, el sujeto y la marca temporal, así que reordenar, cambiar de
 * organización o reasignar un eslabón rompe la cadena. Sin K_audit no se
 * puede recalcular ni el génesis. El truncamiento de la cola (borrar los últimos
 * eslabones) no se detecta: no hay anclaje externo (limitación declarada).
 */

export type ChainEventType =
  | "ACCESS_REGISTERED"
  | "INFRACTION_CREATED"
  | "INFRACTION_STATUS_CHANGED"
  | "ADMIN_ACTION"
  | "SECURITY_EVENT"
  | "DATA_PRUNING"
  | "CHAIN_VERIFIED";

export type ChainEvent = {
  eventType: ChainEventType;
  organizationId: string | null;
  actorRef: string;
  subjectRef?: string | null;
  /** Sin datos personales: solo UUID, enums, conteos y digests. */
  payload: Prisma.InputJsonObject;
};

type Sealed = ChainEvent & { sequence: bigint; createdAt: Date };

/** Clave del candado transaccional que serializa los anexos (evita bifurcar la cadena). */
const CHAIN_LOCK = 727274;

/** JSON canónico: claves ordenadas recursivamente; Date → ISO; bigint → string; undefined se omite. */
export function canonicalStringify(value: unknown): string {
  return JSON.stringify(normalize(value));
}

function normalize(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(normalize);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as object).sort()) {
      const v = (value as Record<string, unknown>)[k];
      if (v !== undefined) out[k] = normalize(v);
    }
    return out;
  }
  return value;
}

function hmac(data: string): string {
  return createHmac("sha256", key("AUDIT_HMAC_KEY")).update(data).digest("hex");
}

export function genesisHash(): string {
  return hmac("SIGTE-GENESIS-v1");
}

export function computeChainHash(prevHash: string, e: Sealed): string {
  const D = canonicalStringify({
    sequence: e.sequence.toString(),
    eventType: e.eventType,
    organizationId: e.organizationId,
    actorRef: e.actorRef,
    subjectRef: e.subjectRef ?? null,
    payload: e.payload,
    createdAt: e.createdAt.toISOString(),
  });
  return hmac(`${D}|${prevHash}`);
}

/**
 * Agrega un eslabón dentro de la transacción del hecho de negocio. El candado
 * `pg_advisory_xact_lock` se libera al confirmar o revertir, así que si el
 * hecho de negocio se revierte, el eslabón también.
 */
export async function appendChain(tx: Prisma.TransactionClient, ev: ChainEvent) {
  const [link] = await appendChainBatch(tx, [ev]);
  return link;
}

/** Varios eslabones con un solo candado (seed, importaciones y depuración). */
export async function appendChainBatch(tx: Prisma.TransactionClient, events: ChainEvent[]) {
  if (events.length === 0) return [];
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CHAIN_LOCK})`;
  const last = await tx.securityAuditLog.findFirst({
    orderBy: { sequence: "desc" },
    select: { sequence: true, hash: true },
  });
  let sequence = last?.sequence ?? BigInt(0);
  let prevHash = last?.hash ?? genesisHash();
  const rows: Prisma.SecurityAuditLogCreateManyInput[] = [];
  for (const ev of events) {
    sequence += BigInt(1);
    const createdAt = new Date();
    const sealed: Sealed = { ...ev, subjectRef: ev.subjectRef ?? null, sequence, createdAt };
    const hash = computeChainHash(prevHash, sealed);
    rows.push({
      sequence,
      eventType: ev.eventType,
      organizationId: ev.organizationId,
      actorRef: ev.actorRef,
      subjectRef: ev.subjectRef ?? null,
      payload: ev.payload,
      prevHash,
      hash,
      createdAt,
    });
    prevHash = hash;
  }
  await tx.securityAuditLog.createMany({ data: rows });
  return rows;
}

// ─── Digest de filas de negocio ─────────────────────────────────────────
// Cada tabla sellada tiene una lista explícita y versionada de columnas, así
// agregar columnas en migraciones futuras no invalida los digests anteriores.

export const DIGEST_FIELDS = {
  AccessLog: {
    1: ["id", "organizationId", "vehicleId", "userId", "guardId", "method", "direction", "blockId", "timestamp", "authorized", "note"],
    // Fase 9: capturas LPR (dispositivo e idempotencia). Los sellos v1 siguen verificándose con v1.
    2: ["id", "organizationId", "vehicleId", "userId", "guardId", "method", "direction", "blockId", "timestamp", "authorized", "note", "lprDeviceId", "lprCaptureId"],
  },
  Infraction: {
    1: ["id", "organizationId", "vehicleId", "userId", "guardId", "type", "description", "status", "createdAt", "resolvedById", "resolvedAt", "resolution", "evidenceUrl"],
  },
  AuditLog: {
    1: ["id", "organizationId", "actorId", "actorName", "action", "entity", "entityId", "detail", "createdAt"],
  },
} as const;

export type SealedTable = keyof typeof DIGEST_FIELDS;
export const DIGEST_VERSION: Record<SealedTable, number> = { AccessLog: 2, Infraction: 1, AuditLog: 1 };

export function rowDigest(table: SealedTable, row: Record<string, unknown>, version = DIGEST_VERSION[table]): string {
  const fields = (DIGEST_FIELDS[table] as Record<number, readonly string[]>)[version];
  if (!fields) throw new Error(`Versión de digest desconocida: ${table} v${version}`);
  const picked: Record<string, unknown> = {};
  for (const f of fields) picked[f] = row[f] ?? null;
  return createHash("sha256").update(canonicalStringify(picked)).digest("hex");
}

/**
 * Fecha probatoria de la fila: la que usa la retención (Fase 10). Se sella en
 * el payload para que verifyRows sepa, aunque la fila ya no exista, si la
 * depuración podía borrarla.
 */
export function evidenceDate(table: SealedTable, row: Record<string, unknown>): string | null {
  const raw = table === "AccessLog" ? row.timestamp : table === "Infraction" ? (row.resolvedAt ?? row.createdAt) : row.createdAt;
  const d = raw instanceof Date ? raw : typeof raw === "string" ? new Date(raw) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

/** Payload estándar de un eslabón que sella una fila de negocio. */
export function sealPayload(table: SealedTable, row: Record<string, unknown>, extra: Prisma.InputJsonObject = {}) {
  return { ...extra, table, rowDigest: rowDigest(table, row), digestV: DIGEST_VERSION[table], at: evidenceDate(table, row) };
}

// ─── Verificación ───────────────────────────────────────────────────────

export type ChainVerification = {
  valid: boolean;
  count: number;
  headSequence: string | null;
  headHash: string | null;
  brokenAt?: string;
  reason?: string;
};

function sameHex(a: string, b: string) {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Recorre la cadena completa por secuencia, en lotes. */
export async function verifyChain(db: PrismaClient | Prisma.TransactionClient, opts: { batch?: number } = {}): Promise<ChainVerification> {
  const batch = opts.batch ?? 1000;
  let prevHash = genesisHash();
  let expected = BigInt(1);
  let count = 0;
  let after = BigInt(0);
  for (;;) {
    const links = await db.securityAuditLog.findMany({
      where: { sequence: { gt: after } },
      orderBy: { sequence: "asc" },
      take: batch,
    });
    if (links.length === 0) break;
    for (const l of links) {
      const at = l.sequence.toString();
      if (l.sequence !== expected) return { valid: false, count, headSequence: at, headHash: l.hash, brokenAt: at, reason: "secuencia_faltante" };
      if (!sameHex(l.prevHash, prevHash)) return { valid: false, count, headSequence: at, headHash: l.hash, brokenAt: at, reason: "enlace_roto" };
      const recomputed = computeChainHash(prevHash, {
        eventType: l.eventType as ChainEventType,
        organizationId: l.organizationId,
        actorRef: l.actorRef,
        subjectRef: l.subjectRef,
        payload: l.payload as Prisma.InputJsonObject,
        sequence: l.sequence,
        createdAt: l.createdAt,
      });
      if (!sameHex(recomputed, l.hash)) return { valid: false, count, headSequence: at, headHash: l.hash, brokenAt: at, reason: "hash_invalido" };
      prevHash = l.hash;
      expected += BigInt(1);
      count++;
      after = l.sequence;
    }
  }
  return { valid: true, count, headSequence: count ? after.toString() : null, headHash: count ? prevHash : null };
}

export type RowsVerification = {
  valid: boolean;
  checked: number;
  mismatches: { table: SealedTable; id: string; sequence: string }[];
  missing: { table: SealedTable; id: string; sequence: string }[];
};

/**
 * Compara el digest actual de cada fila sellada con el último digest sellado
 * para ella. Detecta la manipulación de AccessLog, Infraction y AuditLog
 * aunque esas tablas no sean la cadena.
 *
 * Una fila sellada que ya no existe solo se acepta como depurada si un eslabón
 * DATA_PRUNING posterior a su último sello tiene, para esa tabla, un corte
 * (`cutoffs[tabla]`) posterior a su fecha probatoria. Esa fecha va sellada en
 * el payload (`at`, protegida por el HMAC); en sellos sin `at` se usa la fecha
 * del sello, que nunca es anterior a la probatoria. Cualquier otra fila
 * faltante se reporta (RQ-04): no basta con que exista una depuración
 * posterior, porque así un borrado reciente con los triggers desactivados
 * pasaría inadvertido.
 */
/** Cortes por tabla sellados en un eslabón DATA_PRUNING (`payload.cutoffs`, fechas ISO). */
export function pruningCutoffs(payload: unknown): Partial<Record<SealedTable, Date>> {
  const raw = (payload as { cutoffs?: Record<string, unknown> } | null)?.cutoffs ?? {};
  const out: Partial<Record<SealedTable, Date>> = {};
  for (const t of Object.keys(DIGEST_FIELDS) as SealedTable[]) {
    const d = typeof raw[t] === "string" ? new Date(raw[t] as string) : null;
    if (d && !Number.isNaN(d.getTime())) out[t] = d;
  }
  return out;
}

export async function verifyRows(db: PrismaClient): Promise<RowsVerification> {
  const links = await db.securityAuditLog.findMany({
    where: { subjectRef: { not: null }, payload: { path: ["rowDigest"], not: { equals: null } } },
    orderBy: { sequence: "asc" },
    select: { sequence: true, subjectRef: true, payload: true, createdAt: true },
  });
  const latest = new Map<string, { table: SealedTable; digest: string; version: number; sequence: bigint; sealedAt: Date }>();
  for (const l of links) {
    const p = l.payload as { table?: SealedTable; rowDigest?: string; digestV?: number; at?: string | null };
    if (!p.table || !p.rowDigest || !l.subjectRef) continue;
    latest.set(`${p.table}:${l.subjectRef}`, { table: p.table, digest: p.rowDigest, version: p.digestV ?? 1, sequence: l.sequence, sealedAt: p.at ? new Date(p.at) : l.createdAt });
  }
  const ids: Record<SealedTable, string[]> = { AccessLog: [], Infraction: [], AuditLog: [] };
  for (const [k, v] of latest) ids[v.table].push(k.split(":")[1]);

  const rows = new Map<string, Record<string, unknown>>();
  const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  for (const part of chunk(ids.AccessLog, 1000))
    for (const r of await db.accessLog.findMany({ where: { id: { in: part } } })) rows.set(`AccessLog:${r.id}`, r);
  for (const part of chunk(ids.Infraction, 1000))
    for (const r of await db.infraction.findMany({ where: { id: { in: part } } })) rows.set(`Infraction:${r.id}`, r);
  for (const part of chunk(ids.AuditLog, 1000))
    for (const r of await db.auditLog.findMany({ where: { id: { in: part } } })) rows.set(`AuditLog:${r.id}`, r);

  const prunings = (
    await db.securityAuditLog.findMany({
      where: { eventType: "DATA_PRUNING" },
      select: { sequence: true, payload: true },
      orderBy: { sequence: "asc" },
    })
  ).map((l) => ({ sequence: l.sequence, cutoffs: pruningCutoffs(l.payload) }));
  const pruned = (table: SealedTable, sequence: bigint, sealedAt: Date) =>
    prunings.some((p) => p.sequence > sequence && p.cutoffs[table] !== undefined && sealedAt < p.cutoffs[table]!);

  const mismatches: RowsVerification["mismatches"] = [];
  const missing: RowsVerification["missing"] = [];
  for (const [k, v] of latest) {
    const id = k.split(":")[1];
    const row = rows.get(k);
    if (!row) {
      if (!pruned(v.table, v.sequence, v.sealedAt)) missing.push({ table: v.table, id, sequence: v.sequence.toString() });
      continue;
    }
    if (rowDigest(v.table, row, v.version) !== v.digest) mismatches.push({ table: v.table, id, sequence: v.sequence.toString() });
  }
  return { valid: mismatches.length === 0 && missing.length === 0, checked: latest.size, mismatches, missing };
}
