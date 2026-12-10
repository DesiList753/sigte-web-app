import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { credentialsOff, jsonError, planError, withTenant } from "@/lib/api";
import { featureBlock } from "@/lib/plan";
import { memberByCredential, ownerSelect, withFlatOwner } from "@/lib/members";
import { verifyQrToken } from "@/lib/qr";
import { plateWhere, readPlate, toGuardVerdict } from "@/lib/pii";
import { securityEventFrom } from "@/lib/security-events";
import { tenantSessionRef } from "@/lib/session-id";

function includeFor(organizationId: string) {
  return {
    owner: { select: ownerSelect(organizationId) },
    currentBlock: true,
  } satisfies Prisma.VehicleInclude;
}

/**
 * Consulta en pórtico (Fase 7, RT-03 / RQ-03 / D7). El guardia recibe SOLO el
 * veredicto minimizado (GuardVerdict): veredicto, "Nombre I.", patente
 * (dato operativo), descripción del vehículo y una referencia opaca. Sin RUT,
 * correo, credencial, rol ni infracciones. El ADMIN, que gestiona la
 * organización, recibe además los datos completos en `admin`.
 */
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
      vehicle = await prisma.vehicle.findUnique({ where: plateWhere(organizationId, plate), include });
    } else if (qr) {
      const blocked = featureBlock(session.plan, "QR");
      if (blocked) return planError(blocked);
      const vResult = await verifyQrToken(qr, organizationId);
      if (!vResult.ok) {
        return NextResponse.json({ verdict: null, qrError: vResult.error === "expirado" ? "expirado" : "invalido" });
      }
      // Solo consulta: el consumo del jti ocurre al registrar el acceso (Fase 6).
      const used = await prisma.usedNonce.findUnique({ where: { jti: vResult.jti }, select: { id: true } });
      if (used) return NextResponse.json({ verdict: null, qrError: "usado" });
      vehicle = await prisma.vehicle.findFirst({
        where: { id: vResult.vehicleId, organizationId, archivedAt: null },
        include,
      });
    } else if (uid) {
      if (!session.credentials) return credentialsOff();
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

    if (!vehicle) return NextResponse.json({ verdict: null });

    const verdict = toGuardVerdict(vehicle);
    if (session.role !== "ADMIN" || url.searchParams.get("view") === "guard") return NextResponse.json({ verdict });

    const openInfractions = session.plan.features.includes("INFRACTIONS")
      ? await prisma.infraction.count({ where: { vehicleId: vehicle.id, status: "OPEN" } })
      : 0;
    const owner = withFlatOwner(vehicle).owner;
    // RQ-07: audita toda consulta administrativa que entrega datos personales completos (sin PII en el detalle).
    await securityEventFrom(req, {
      type: "PII_VIEW",
      organizationId,
      userId: session.sub,
      sessionRef: tenantSessionRef(session),
      detail: { targetVehicleId: vehicle.id, targetUserId: owner.id },
    });
    return NextResponse.json({
      verdict,
      admin: {
        plate: readPlate(vehicle),
        owner: { id: owner.id, name: owner.name, email: owner.email, role: owner.role, credentialId: owner.credentialId },
        openInfractions,
      },
    });
  },
  { roles: ["GUARD", "ADMIN"], rateLimit: "ACCESS" }
);
