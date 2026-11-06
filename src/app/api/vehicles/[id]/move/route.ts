import { NextResponse } from "next/server";
import { z } from "zod";
import { idParam } from "@/lib/ids";
import { prisma } from "@/lib/prisma";
import { jsonError, parseJson, withTenant } from "@/lib/api";
import { findBlockingEventForBlock } from "@/lib/events";
import { actorRef, sealAccess } from "@/lib/audit";
import { maskedPlateOf, readPlate } from "@/lib/pii";

const moveSchema = z.object({
  blockId: idParam,
});

export const POST = withTenant<{ id: string }>(
  async (req, { session, params }) => {
    const parsed = await parseJson(req, moveSchema);
    if (!parsed.ok) return parsed.response;
    const organizationId = session.organizationId;

    const vehicle = await prisma.vehicle.findFirst({
      where: { id: params.id, organizationId, archivedAt: null },
      include: { currentBlock: true },
    });
    if (!vehicle) return jsonError(404, "Vehículo no encontrado");
    if (!vehicle.currentBlockId)
      return jsonError(400, "El vehículo no está dentro del estacionamiento");

    const target = await prisma.parkingBlock.findFirst({
      where: { id: parsed.data.blockId, organizationId, archivedAt: null },
    });
    if (!target) return jsonError(404, "Bloque destino no encontrado");

    if (vehicle.currentBlockId === target.id)
      return jsonError(400, "El vehículo ya está en ese bloque");

    if (target.active === false)
      return jsonError(409, `El bloque ${target.name} tiene el ingreso desactivado`);

    const blockingEvent = await findBlockingEventForBlock(organizationId, target.id);
    if (blockingEvent)
      return jsonError(409, `Ingreso cerrado en ${target.name} por evento: ${blockingEvent.title}`);

    const from = vehicle.currentBlock?.name ?? "—";

    await prisma.$transaction(async (tx) => {
      await tx.vehicle.update({
        where: { id: vehicle.id },
        data: { currentBlockId: target.id },
      });
      const log = await tx.accessLog.create({
        data: {
          organizationId,
          vehicleId: vehicle.id,
          userId: vehicle.ownerId,
          guardId: session.sub,
          method: "MANUAL",
          direction: "IN",
          blockId: target.id,
          authorized: vehicle.authorized,
          note: `Reubicado desde ${from} → ${target.name}`,
        },
      });
      await sealAccess(tx, log, { actorRef: actorRef(session.sub), extra: { relocation: true } });
    });

    return NextResponse.json({
      ok: true,
      vehicle: { id: vehicle.id, plate: session.role === "GUARD" ? maskedPlateOf(vehicle) : readPlate(vehicle) },
      from,
      to: target.name,
    });
  },
  { roles: ["GUARD", "ADMIN"] }
);
