/**
 * Verifica la cadena SecurityAuditLog y los digests de las filas selladas
 * (Fase 3). Uso: `pnpm audit:verify`. Sale con código 1 si algo no cuadra.
 */
import { PrismaClient } from "@prisma/client";
import { verifyChain, verifyRows } from "../src/lib/audit-chain";

const prisma = new PrismaClient();

async function main() {
  const chain = await verifyChain(prisma);
  const rows = await verifyRows(prisma);
  console.log(
    JSON.stringify(
      { chain, rows: { valid: rows.valid, checked: rows.checked, mismatches: rows.mismatches, missing: rows.missing } },
      null,
      2
    )
  );
  if (!chain.valid || !rows.valid) process.exitCode = 1;
}

main().finally(() => prisma.$disconnect());
