import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError, planError, withTenant } from "@/lib/api";
import { featureBlock } from "@/lib/plan";
import { memberByCredential, ownerSelect, withFlatOwner } from "@/lib/members";
import { verifyQrToken } from "@/lib/qr";
import { plateWhere, toVehicleJSON } from "@/lib/pii";

function includeFor(organizationId: string) {
  return {
    owner: { select: ownerSelect(organizationId) },
    currentBlock: true,
  } satisfies Prisma.VehicleInclude;
}

export const GET = withTenant(
  async (req, { session }) => {
    const url = new URL(req.url);
    const plate = url.searchParams.get("plate")?.trim();
    const qr = url.searchParams.get("qr");
    const uid = url.searchParams.get("uid");
    const organizationId = session.organizationId;
    const include = includeFor(organizationId);

    let vehicle = null;
    if (plate) {
      vehicle = await prisma.vehicle.findUnique({
        where: plateWhere(organizationId, plate),
        include,
      });
    } else if (qr) {
      const blocked = featureBlock(session.plan, "QR");
      if (blocked) return planError(blocked);
      const vResult = await verifyQrToken(qr, organizationId);
      if (!vResult.ok) {
        return NextResponse.json({ vehicle: null, qrError: vResult.error === "expirado" ? "expirado" : "invalido" });
      }
      // Solo consulta: el consumo del jti ocurre al registrar el acceso (Fase 6).
      const used = await prisma.usedNonce.findUnique({ where: { jti: vResult.jti }, select: { id: true } });
      if (used) return NextResponse.json({ vehicle: null, qrError: "usado" });
      vehicle = await prisma.vehicle.findFirst({
        where: { id: vResult.vehicleId, organizationId, archivedAt: null },
        include,
      });
    } else if (uid) {
      const member = await memberByCredential(organizationId, uid);
      if (member) {
        vehicle = await prisma.vehicle.findFirst({
          where: { ownerId: member.userId, organizationId, archivedAt: null },
          orderBy: { createdAt: "desc" },
          include,
        });
      }
    } else {
      return jsonError(400, "Indica plate, qr o uid");
    }

    if (!vehicle) return NextResponse.json({ vehicle: null });

    const openInfractions = session.plan.features.includes("INFRACTIONS")
      ? await prisma.infraction.count({ where: { vehicleId: vehicle.id, status: "OPEN" } })
      : 0;

    return NextResponse.json({
      vehicle: toVehicleJSON(withFlatOwner(vehicle), session.role === "GUARD" ? "masked" : "full"),
      openInfractions,
    });
  },
  { roles: ["GUARD", "ADMIN"] }
);
