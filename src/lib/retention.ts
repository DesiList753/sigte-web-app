import type { Prisma, PrismaClient } from "@prisma/client";
import { appendChain } from "./audit-chain";
import { SYSTEM_ACTOR_REF } from "./audit";

/**
 * Retención y depuración (Fase 10, RT-05 / RQ-10).
 *
 * | Dato                                    | Retención                      |
 * |-----------------------------------------|--------------------------------|
 * | AccessLog                               | 3 años desde `timestamp`       |
 * | Infraction RESOLVED/DISMISSED           | 3 años desde `resolvedAt`      |
 * | AuditLog                                | 3 años desde `createdAt`       |
 * | Vehicle archivado sin accesos/infracc.  | 3 años desde `archivedAt`      |
 * | ParkingBlock archivado sin accesos      | 3 años desde `archivedAt`      |
 * | UsedNonce                               | `expiresAt` + 1 día            |
 * | RateLimitCounter                        | 1 día sin actualizar           |
 * | SecurityEvent, Notification             | 1 año                          |
 * | PasswordResetToken                      | vencido o usado                |
 * | SecurityAuditLog                        | no se borra (sin datos personales) |
 *
 * Orden por las FK Restrict (Fase 2): primero las bitácoras, después los
 * vehículos y bloques archivados que ya no tengan referencias. Cada lote va en
 * su propia transacción. Al terminar se sella un eslabón DATA_PRUNING con los
 * conteos y el corte por tabla (`cutoffs`), que verifyRows usa para distinguir
 * una fila depurada de una eliminada.
 */

export const BATCH = 5_000;
const DAY = 86_400_000;
/** Margen para que el corte de la app nunca sea más reciente que el del trigger (relojes app/BD). */
const CLOCK_MARGIN_MS = 60 * 60_000;

export type RetentionCounts = {
  accessLogs: number;
  infractions: number;
  auditLogs: number;
  vehicles: number;
  blocks: number;
  usedNonces: number;
  rateLimitCounters: number;
  securityEvents: number;
  notifications: number;
  passwordResetTokens: number;
};

export type RetentionResult = {
  dryRun: boolean;
  partial: boolean;
  cutoff: string;
  cutoffs: { AccessLog: string; Infraction: string; AuditLog: string; shortTerm: string };
  purged: RetentionCounts;
};

function yearsAgo(now: Date, years: number) {
  const d = new Date(now);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d;
}

export function retentionCutoffs(now: Date = new Date()) {
  const longTerm = new Date(yearsAgo(now, 3).getTime() - CLOCK_MARGIN_MS);
  return {
    longTerm,
    shortTerm: yearsAgo(now, 1),
    nonce: new Date(now.getTime() - DAY),
    counter: new Date(now.getTime() - DAY),
  };
}

type Db = PrismaClient;
type Purge = {
  key: keyof RetentionCounts;
  count: () => Promise<number>;
  /** Ids del próximo lote, o null si la tabla admite deleteMany directo. */
  ids?: () => Promise<string[]>;
  remove: (tx: Prisma.TransactionClient, ids?: string[]) => Promise<number>;
};

function plan(db: Db, now: Date): Purge[] {
  const c = retentionCutoffs(now);
  const accessWhere = { timestamp: { lt: c.longTerm } };
  const infractionWhere = { status: { in: ["RESOLVED", "DISMISSED"] as ("RESOLVED" | "DISMISSED")[] }, resolvedAt: { lt: c.longTerm } };
  const auditWhere = { createdAt: { lt: c.longTerm } };
  const vehicleWhere = { archivedAt: { lt: c.longTerm }, accessLogs: { none: {} }, infractions: { none: {} } };
  const blockWhere = { archivedAt: { lt: c.longTerm }, accessLogs: { none: {} }, defaultOf: { is: null } };
  const batchIds = (rows: { id: string }[]) => rows.map((r) => r.id);
  return [
    {
      key: "accessLogs",
      count: () => db.accessLog.count({ where: accessWhere }),
      ids: async () => batchIds(await db.accessLog.findMany({ where: accessWhere, select: { id: true }, take: BATCH })),
      remove: async (tx, ids) => (await tx.accessLog.deleteMany({ where: { id: { in: ids } } })).count,
    },
    {
      key: "infractions",
      count: () => db.infraction.count({ where: infractionWhere }),
      ids: async () => batchIds(await db.infraction.findMany({ where: infractionWhere, select: { id: true }, take: BATCH })),
      remove: async (tx, ids) => (await tx.infraction.deleteMany({ where: { id: { in: ids } } })).count,
    },
    {
      key: "auditLogs",
      count: () => db.auditLog.count({ where: auditWhere }),
      ids: async () => batchIds(await db.auditLog.findMany({ where: auditWhere, select: { id: true }, take: BATCH })),
      remove: async (tx, ids) => (await tx.auditLog.deleteMany({ where: { id: { in: ids } } })).count,
    },
    {
      key: "vehicles",
      count: () => db.vehicle.count({ where: vehicleWhere }),
      ids: async () => batchIds(await db.vehicle.findMany({ where: vehicleWhere, select: { id: true }, take: BATCH })),
      remove: async (tx, ids) => (await tx.vehicle.deleteMany({ where: { id: { in: ids } } })).count,
    },
    {
      key: "blocks",
      count: () => db.parkingBlock.count({ where: blockWhere }),
      ids: async () => batchIds(await db.parkingBlock.findMany({ where: blockWhere, select: { id: true }, take: BATCH })),
      remove: async (tx, ids) => (await tx.parkingBlock.deleteMany({ where: { id: { in: ids } } })).count,
    },
    {
      key: "usedNonces",
      count: () => db.usedNonce.count({ where: { expiresAt: { lt: c.nonce } } }),
      remove: async (tx) => (await tx.usedNonce.deleteMany({ where: { expiresAt: { lt: c.nonce } } })).count,
    },
    {
      key: "rateLimitCounters",
      count: () => db.rateLimitCounter.count({ where: { updatedAt: { lt: c.counter } } }),
      remove: async (tx) => (await tx.rateLimitCounter.deleteMany({ where: { updatedAt: { lt: c.counter } } })).count,
    },
    {
      key: "securityEvents",
      count: () => db.securityEvent.count({ where: { createdAt: { lt: c.shortTerm } } }),
      remove: async (tx) => (await tx.securityEvent.deleteMany({ where: { createdAt: { lt: c.shortTerm } } })).count,
    },
    {
      key: "notifications",
      count: () => db.notification.count({ where: { createdAt: { lt: c.shortTerm } } }),
      remove: async (tx) => (await tx.notification.deleteMany({ where: { createdAt: { lt: c.shortTerm } } })).count,
    },
    {
      key: "passwordResetTokens",
      count: () => db.passwordResetToken.count({ where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] } }),
      remove: async (tx) =>
        (await tx.passwordResetToken.deleteMany({ where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] } })).count,
    },
  ];
}

/**
 * Ejecuta (o simula con `dryRun`) la depuración. `budgetMs` corta el bucle
 * antes del límite de duración de la función: si queda trabajo, el resultado
 * (y el eslabón) lleva `partial: true` y la siguiente ejecución continúa.
 */
export async function runRetention(
  db: Db,
  opts: { dryRun?: boolean; now?: Date; budgetMs?: number; actorRef?: string } = {}
): Promise<RetentionResult> {
  const now = opts.now ?? new Date();
  const dryRun = !!opts.dryRun;
  const deadline = Date.now() + (opts.budgetMs ?? Infinity);
  const c = retentionCutoffs(now);
  const purged = Object.fromEntries(
    ["accessLogs", "infractions", "auditLogs", "vehicles", "blocks", "usedNonces", "rateLimitCounters", "securityEvents", "notifications", "passwordResetTokens"].map((k) => [k, 0])
  ) as RetentionCounts;
  let partial = false;

  for (const step of plan(db, now)) {
    if (dryRun) {
      purged[step.key] = await step.count();
      continue;
    }
    if (!step.ids) {
      if (Date.now() > deadline) {
        partial = true;
        break;
      }
      purged[step.key] += await db.$transaction((tx) => step.remove(tx));
      continue;
    }
    for (;;) {
      if (Date.now() > deadline) {
        partial = true;
        break;
      }
      const ids = await step.ids();
      if (ids.length === 0) break;
      purged[step.key] += await db.$transaction((tx) => step.remove(tx, ids));
      if (ids.length < BATCH) break;
    }
    if (partial) break;
  }

  const iso = c.longTerm.toISOString();
  const result: RetentionResult = {
    dryRun,
    partial,
    cutoff: iso,
    cutoffs: { AccessLog: iso, Infraction: iso, AuditLog: iso, shortTerm: c.shortTerm.toISOString() },
    purged,
  };
  if (!dryRun) {
    await db.$transaction((tx) =>
      appendChain(tx, {
        eventType: "DATA_PRUNING",
        organizationId: null,
        actorRef: opts.actorRef ?? SYSTEM_ACTOR_REF(),
        payload: { cutoffs: result.cutoffs, purged, partial },
      })
    );
  }
  return result;
}
