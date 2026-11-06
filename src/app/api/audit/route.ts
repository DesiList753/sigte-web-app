import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/api";
import { lastIntegrity } from "@/lib/integrity";

export const GET = withTenant(
  async (req, { session }) => {
    const limit = Math.min(parseInt(new URL(req.url).searchParams.get("limit") ?? "100", 10) || 100, 500);
    const logs = await prisma.auditLog.findMany({
      where: { organizationId: session.organizationId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    // Solo el estado de la última verificación global, sin detalles de otras organizaciones.
    const integrity = await lastIntegrity(prisma);
    return NextResponse.json({ logs, integrity: integrity && { valid: integrity.valid, verifiedAt: integrity.verifiedAt, source: integrity.source } });
  },
  { roles: ["ADMIN"] }
);
