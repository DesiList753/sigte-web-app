import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, withPlatform } from "@/lib/api";
import { isUuid } from "@/lib/ids";

export const GET = withPlatform(async (req) => {
  const url = new URL(req.url);
  const organizationId = url.searchParams.get("organizationId");
  if (organizationId && !isUuid(organizationId)) return jsonError(400, "Identificador inválido");
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "100", 10) || 100, 1), 500);

  const logs = await prisma.auditLog.findMany({
    where: organizationId ? { organizationId } : {},
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { organization: { select: { id: true, slug: true, displayName: true } } },
  });
  return NextResponse.json({ logs });
});
