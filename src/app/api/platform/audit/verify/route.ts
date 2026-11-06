import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withPlatform } from "@/lib/api";
import { actorRef } from "@/lib/audit";
import { lastIntegrity, runIntegrityCheck } from "@/lib/integrity";

// Recorre la cadena completa: puede tardar con muchos eslabones.
export const maxDuration = 60;

/** Último resultado de la verificación de integridad (Fase 3). */
export const GET = withPlatform(async () => {
  return NextResponse.json({ status: await lastIntegrity(prisma) });
});

/** Verifica ahora la cadena y los digests de las filas selladas, y sella el resultado. */
export const POST = withPlatform(async (_req, { session }) => {
  const report = await runIntegrityCheck(prisma, { actorRef: actorRef(session.sub) });
  return NextResponse.json({
    status: report.status,
    chain: report.chain,
    rows: { valid: report.rows.valid, checked: report.rows.checked, mismatches: report.rows.details.mismatches, missing: report.rows.details.missing },
  });
});
