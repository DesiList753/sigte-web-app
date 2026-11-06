import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseJson, withTenant } from "@/lib/api";
import { recordAudit, sealInfraction } from "@/lib/audit";
import { maskedPlateOf } from "@/lib/pii";

const patchSchema = z.object({
  status: z.enum(["OPEN", "ACKNOWLEDGED", "RESOLVED", "DISMISSED"]),
  resolution: z.string().optional(),
});

export const PATCH = withTenant<{ id: string }>(
  async (req, { session, params }) => {
    const parsed = await parseJson(req, patchSchema);
    if (!parsed.ok) return parsed.response;
    const { status, resolution } = parsed.data;

    const infraction = await prisma.infraction.findFirst({
      where: { id: params.id, organizationId: session.organizationId },
      include: { vehicle: { select: { id: true, plateCipher: true } } },
    });
    if (!infraction) return jsonError(404, "Infracción no encontrada");

    if (session.role === "USER") {
      if (status !== "ACKNOWLEDGED")
        return jsonError(403, "Solo puedes reconocer la infracción");
      if (infraction.userId !== session.sub)
        return jsonError(403, "No eres el dueño de esta infracción");
      if (infraction.status !== "OPEN")
        return jsonError(400, "La infracción ya fue procesada");
    }

    const closes = session.role !== "USER" && (status === "RESOLVED" || status === "DISMISSED");
    // Cada cambio de estado sella el nuevo digest de la fila (Fase 3); solo cambian
    // status y resolución: el trigger impide tocar los campos probatorios.
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.infraction.update({
        where: { id: infraction.id },
        data: closes
          ? { status, resolvedById: session.sub, resolvedAt: new Date(), ...(resolution ? { resolution } : {}) }
          : { status },
      });
      await sealInfraction(tx, row, "INFRACTION_STATUS_CHANGED", session.sub);
      if (closes) {
        await recordAudit(tx, {
          organizationId: session.organizationId,
          actor: session,
          action: "RESOLVE",
          entity: "INFRACTION",
          entityId: infraction.id,
          detail: { vehicleId: infraction.vehicleId, plate: maskedPlateOf(infraction.vehicle), status },
        });
      }
      return row;
    });
    return NextResponse.json({ infraction: updated });
  },
  { roles: ["USER", "GUARD", "ADMIN"], feature: "INFRACTIONS" }
);
