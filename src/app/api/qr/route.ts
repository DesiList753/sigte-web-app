import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { jsonError, withTenant } from "@/lib/api";
import { signQrToken } from "@/lib/qr";
import { isUuid } from "@/lib/ids";
import { maskedPlateOf } from "@/lib/pii";

export const GET = withTenant(async (req, { session }) => {
  const url = new URL(req.url);
  const vehicleId = url.searchParams.get("vehicleId");
  if (!vehicleId) return jsonError(400, "vehicleId requerido");
  if (!isUuid(vehicleId)) return jsonError(400, "Identificador inválido");

  const vehicle = await prisma.vehicle.findFirst({
    where: { id: vehicleId, organizationId: session.organizationId, archivedAt: null },
  });
  if (!vehicle) return jsonError(404, "Vehículo no encontrado");

  if (session.role === "USER" && vehicle.ownerId !== session.sub)
    return jsonError(403, "No es tu vehículo");

  const { token, expiresAt } = await signQrToken({
    vehicleId: vehicle.id,
    organizationId: session.organizationId,
    issuedBy: session.sub,
  });
  const dataUrl = await QRCode.toDataURL(token, {
    margin: 1,
    width: 360,
    color: { dark: "#0f172a", light: "#ffffff" },
  });

  return NextResponse.json({
    token,
    dataUrl,
    // Fase 6: la respuesta no lleva la patente en claro.
    vehicle: { id: vehicle.id, plate: maskedPlateOf(vehicle) },
    expiresAt: expiresAt.getTime(),
  });
}, { feature: "QR", rateLimit: "QR" });
