import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseJson, withTenant } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { maskedPlateOf, toVehicleJSON } from "@/lib/pii";

const updateSchema = z.object({
  make: z.string().optional(),
  model: z.string().optional(),
  color: z.string().optional(),
  authorized: z.boolean().optional(),
});

export const PATCH = withTenant<{ id: string }>(async (req, { session, params }) => {
  const vehicle = await prisma.vehicle.findFirst({
    where: { id: params.id, organizationId: session.organizationId, archivedAt: null },
  });
  if (!vehicle) return jsonError(404, "Vehículo no encontrado");

  if (session.role === "USER" && vehicle.ownerId !== session.sub)
    return jsonError(403, "No puedes editar este vehículo");

  const parsed = await parseJson(req, updateSchema);
  if (!parsed.ok) return parsed.response;

  if (session.role === "USER" && parsed.data.authorized !== undefined)
    return jsonError(403, "Solo un guardia o administrador puede cambiar la autorización");

  const updated = await prisma.vehicle.update({
    where: { id: vehicle.id },
    data: parsed.data,
  });
  return NextResponse.json({ vehicle: toVehicleJSON(updated, session.role === "GUARD" ? "masked" : "full") });
});

export const DELETE = withTenant<{ id: string }>(async (_req, { session, params }) => {
  const vehicle = await prisma.vehicle.findFirst({
    where: { id: params.id, organizationId: session.organizationId, archivedAt: null },
  });
  if (!vehicle) return jsonError(404, "Vehículo no encontrado");

  if (session.role === "USER" && vehicle.ownerId !== session.sub)
    return jsonError(403, "No puedes eliminar este vehículo");

  await prisma.$transaction(async (tx) => {
    // Borrado lógico (Fase 2): sus accesos e infracciones son evidencia y no se borran.
    await tx.vehicle.update({
      where: { id: vehicle.id },
      // activePlateIndex = null libera la patente para un vehículo nuevo (Fase 2/5).
      data: { archivedAt: new Date(), authorized: false, currentBlockId: null, activePlateIndex: null },
    });
    await recordAudit(tx, {
      organizationId: session.organizationId,
      actor: session,
      action: "DELETE",
      entity: "VEHICLE",
      entityId: vehicle.id,
      detail: { vehicleId: vehicle.id, plate: maskedPlateOf(vehicle) },
    });
  });
  return NextResponse.json({ ok: true });
});
