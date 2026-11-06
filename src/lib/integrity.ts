import type { PrismaClient } from "@prisma/client";
import { appendChain, verifyChain, verifyRows, type ChainVerification } from "./audit-chain";

export type IntegrityStatus = {
  valid: boolean;
  verifiedAt: string;
  source: "manual" | "cron";
  headSequence: string | null;
};

export type IntegrityReport = {
  chain: ChainVerification;
  rows: { valid: boolean; checked: number; mismatches: number; missing: number; details: Awaited<ReturnType<typeof verifyRows>> };
  status: IntegrityStatus;
};

/** Último resultado registrado (verificación manual o anclaje diario). */
export async function lastIntegrity(db: PrismaClient): Promise<IntegrityStatus | null> {
  const link = await db.securityAuditLog.findFirst({
    where: { eventType: { in: ["CHAIN_VERIFIED", "CHAIN_ANCHOR"] } },
    orderBy: { sequence: "desc" },
    select: { eventType: true, payload: true, createdAt: true },
  });
  if (!link) return null;
  const p = link.payload as { valid?: boolean; rowsValid?: boolean; headSequence?: string | null };
  return {
    valid: Boolean(p.valid) && p.rowsValid !== false,
    verifiedAt: link.createdAt.toISOString(),
    source: link.eventType === "CHAIN_ANCHOR" ? "cron" : "manual",
    headSequence: p.headSequence ?? null,
  };
}

/**
 * Verifica la cadena completa y los digests de filas, y deja el resultado
 * sellado como eslabón (CHAIN_VERIFIED o CHAIN_ANCHOR). El eslabón se agrega
 * después de verificar, así que no forma parte de lo verificado.
 */
export async function runIntegrityCheck(
  db: PrismaClient,
  opts: { actorRef: string; eventType?: "CHAIN_VERIFIED" | "CHAIN_ANCHOR" }
): Promise<IntegrityReport> {
  const chain = await verifyChain(db);
  const rows = await verifyRows(db);
  const eventType = opts.eventType ?? "CHAIN_VERIFIED";
  const link = await db.$transaction((tx) =>
    appendChain(tx, {
      eventType,
      organizationId: null,
      actorRef: opts.actorRef,
      payload: {
        valid: chain.valid,
        count: chain.count,
        headSequence: chain.headSequence,
        headHash: chain.headHash,
        brokenAt: chain.brokenAt ?? null,
        reason: chain.reason ?? null,
        rowsValid: rows.valid,
        rowsChecked: rows.checked,
        rowsMismatches: rows.mismatches.length,
        rowsMissing: rows.missing.length,
      },
    })
  );
  return {
    chain,
    rows: { valid: rows.valid, checked: rows.checked, mismatches: rows.mismatches.length, missing: rows.missing.length, details: rows },
    status: {
      valid: chain.valid && rows.valid,
      verifiedAt: link.createdAt instanceof Date ? link.createdAt.toISOString() : new Date().toISOString(),
      source: eventType === "CHAIN_ANCHOR" ? "cron" : "manual",
      headSequence: chain.headSequence,
    },
  };
}
