import { NextResponse } from "next/server";
import type { Prisma, SecurityEventType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError, withPlatform } from "@/lib/api";
import { isUuid } from "@/lib/ids";
import { SEVERITY } from "@/lib/security-events";

const TYPES = Object.keys(SEVERITY) as SecurityEventType[];

/** Eventos de seguridad de toda la plataforma (Fase 4). Solo SUPER_ADMIN. */
export const GET = withPlatform(async (req) => {
  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  const organizationId = url.searchParams.get("organizationId");
  const limit = Math.min(Math.max(parseInt(url.searchParams.get("limit") ?? "200", 10) || 200, 1), 500);
  if (type && !TYPES.includes(type as SecurityEventType)) return jsonError(400, "Tipo de evento inválido");
  if (organizationId && !isUuid(organizationId)) return jsonError(400, "Identificador inválido");

  const where: Prisma.SecurityEventWhereInput = {};
  if (type) where.type = type as SecurityEventType;
  if (organizationId) where.organizationId = organizationId;

  const events = await prisma.securityEvent.findMany({ where, orderBy: { createdAt: "desc" }, take: limit });
  return NextResponse.json({ events, types: TYPES });
});
