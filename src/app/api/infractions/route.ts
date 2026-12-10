import { NextResponse } from "next/server";
import { z } from "zod";
import { idParam } from "@/lib/ids";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError, parseJson, withTenant } from "@/lib/api";
import { sealInfraction } from "@/lib/audit";
import { maskedPlateOf, plateWhere, toVehicleJSON } from "@/lib/pii";

export const GET = withTenant(async (_req, { session }) => {
  const where: Prisma.InfractionWhereInput = { organizationId: session.organizationId };
  if (session.role === "USER") where.userId = session.sub;
  else if (session.role === "GUARD") where.guardId = session.sub;

  const infractions = await prisma.infraction.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      vehicle: { select: { id: true, plateCipher: true } },
      guard: { select: { id: true, name: true } },
      user: { select: { id: true, name: true, email: true } },
    },
  });
  // Fase 5/7: el guardia recibe la patente (dato operativo) y no los datos del dueño.
  const guardView = session.role === "GUARD";
  return NextResponse.json({
    infractions: infractions.map(({ vehicle, user, ...i }) => ({
      ...i,
      vehicle: toVehicleJSON(vehicle),
      user: guardView ? null : user,
    })),
  });
}, { feature: "INFRACTIONS" });

const createSchema = z.object({
  vehicleId: idParam.optional(),
  plate: z.string().optional(),
  type: z.enum([
    "WRONG_BLOCK",
    "UNAUTHORIZED_ENTRY",
    "DOUBLE_PARKING",
    "EXPIRED_PERMIT",
    "BLOCKING_ACCESS",
    "SPEEDING",
    "OTHER",
  ]),
  description: z.string().min(3),
});

export const POST = withTenant(
  async (req, { session }) => {
    const parsed = await parseJson(req, createSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const organizationId = session.organizationId;

    let vehicle = null;
    if (body.vehicleId) {
      vehicle = await prisma.vehicle.findFirst({ where: { id: body.vehicleId, organizationId, archivedAt: null } });
    } else if (body.plate) {
      vehicle = await prisma.vehicle.findUnique({ where: plateWhere(organizationId, body.plate) });
    }
    if (!vehicle) return jsonError(404, "Vehículo no encontrado");

    const infraction = await prisma.$transaction(async (tx) => {
      const created = await tx.infraction.create({
        data: {
          organizationId,
          vehicleId: vehicle.id,
          userId: vehicle.ownerId,
          guardId: session.sub,
          type: body.type,
          description: body.description,
          status: "OPEN",
        },
      });
      await tx.notification.create({
        data: {
          organizationId,
          userId: vehicle.ownerId,
          title: "Nueva infracción registrada",
          message: `Patente ${maskedPlateOf(vehicle)}: ${body.description}`,
        },
      });
      await sealInfraction(tx, created, "INFRACTION_CREATED", session.sub);
      return created;
    });

    return NextResponse.json({ infraction }, { status: 201 });
  },
  { roles: ["GUARD", "ADMIN"], feature: "INFRACTIONS" }
);
