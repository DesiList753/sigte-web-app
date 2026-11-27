import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { AccessLog } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseJson } from "@/lib/api";
import { withLprDevice } from "@/lib/lpr-auth";
import { LPR_MIN_CONFIDENCE } from "@/lib/lpr";
import { checkAccessBlock } from "@/lib/access-rules";
import { actorRef, sealAccess } from "@/lib/audit";
import { plateWhere, readPlate } from "@/lib/pii";
import { maskPlate, normalizePlate } from "@/lib/masking";
import { consume } from "@/lib/rate-limit";
import { isUniqueViolation } from "@/lib/db-errors";
import { securityEventFrom } from "@/lib/security-events";

/**
 * Captura de una cámara LPR (Fase 9, RQ-08 / D4). El índice ciego resuelve la
 * patente sin descifrar la tabla. Con baja confianza, patente desconocida,
 * vehículo no autorizado o bloque cerrado no se registra nada y se responde
 * DENY: lo resuelve el guardia por QR o credencial. Un captureId repetido
 * devuelve el veredicto original (idempotencia).
 */
const captureSchema = z.strictObject({
  captureId: z.string().trim().min(1).max(64),
  plate: z.string().trim().min(4).max(12),
  direction: z.enum(["IN", "OUT"]),
  confidence: z.number().min(0).max(1),
  capturedAt: z.string().datetime({ offset: true }),
});

type Motivo = "BAJA_CONFIANZA" | "NO_REGISTRADO" | "VEHICULO_NO_AUTORIZADO" | "BLOQUE_CERRADO" | "BLOQUE_LLENO" | "BLOQUE_NO_ENCONTRADO";

function deny(patente: string, gateId: string, motivo: Motivo, started: number) {
  return respond({ veredicto: "DENY", autorizado: false, patente, gateId, motivo }, 200, started);
}

function respond(body: Record<string, unknown>, status: number, started: number) {
  return NextResponse.json(body, { status, headers: { "Server-Timing": `app;dur=${(performance.now() - started).toFixed(1)}` } });
}

async function registered(log: AccessLog & { vehicle: { id: string; plateCipher: string } }, gateId: string, started: number, status = 200) {
  return respond(
    { veredicto: "ALLOW", autorizado: true, patente: readPlate(log.vehicle), gateId, accessLogId: log.id },
    status,
    started
  );
}

export const POST = withLprDevice(async (req: NextRequest, { device, organizationId }) => {
  const started = performance.now();
  const quota = await consume("LPR", `dev:${device.id}`);
  if (!quota.allowed) {
    await securityEventFrom(req, {
      type: "RATE_LIMITED",
      organizationId,
      userId: device.id,
      detail: { tier: "LPR", deviceId: device.id },
    });
    return NextResponse.json(
      { error: "Demasiadas capturas. Espera un momento.", code: "RATE_LIMITED" },
      { status: 429, headers: { "Retry-After": String(quota.retryAfter) } }
    );
  }
  const parsed = await parseJson(req, captureSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;
  const gateId = device.gateLabel;

  const previous = await prisma.accessLog.findUnique({
    where: { lprDeviceId_lprCaptureId: { lprDeviceId: device.id, lprCaptureId: body.captureId } },
    include: { vehicle: { select: { id: true, plateCipher: true } } },
  });
  if (previous) return registered(previous, gateId, started);

  const plate = normalizePlate(body.plate);
  // La respuesta lleva la patente completa (dato operativo); el aviso al dueño, enmascarada.
  const masked = maskPlate(plate);
  if (body.confidence < LPR_MIN_CONFIDENCE) return deny(plate, gateId, "BAJA_CONFIANZA", started);

  const vehicle = await prisma.vehicle.findUnique({ where: plateWhere(organizationId, body.plate) });
  if (!vehicle) return deny(plate, gateId, "NO_REGISTRADO", started);
  if (body.direction === "IN" && !vehicle.authorized) return deny(plate, gateId, "VEHICULO_NO_AUTORIZADO", started);

  const blockCheck = await checkAccessBlock(organizationId, body.direction, body.direction === "IN" ? device.blockId : null);
  if (!blockCheck.ok) return deny(plate, gateId, blockCheck.reason, started);
  const blockId = blockCheck.block?.id ?? null;

  try {
    const log = await prisma.$transaction(async (tx) => {
      const created = await tx.accessLog.create({
        data: {
          organizationId,
          vehicleId: vehicle.id,
          userId: vehicle.ownerId,
          guardId: null,
          method: "PLATE",
          direction: body.direction,
          blockId,
          authorized: true,
          lprDeviceId: device.id,
          lprCaptureId: body.captureId,
        },
        include: { block: true },
      });
      await tx.vehicle.update({
        where: { id: vehicle.id },
        data: { currentBlockId: body.direction === "IN" ? blockId : null },
      });
      const message =
        body.direction === "IN"
          ? `Vehículo ${masked} ingresó${created.block ? ` a ${created.block.name}` : ""} (${device.gateLabel}).`
          : `Vehículo ${masked} salió (${device.gateLabel}).`;
      await tx.notification.create({
        data: { organizationId, userId: vehicle.ownerId, title: body.direction === "IN" ? "Ingreso registrado" : "Salida registrada", message },
      });
      await sealAccess(tx, created, {
        actorRef: actorRef(device.id),
        extra: { lprDeviceId: device.id, lprCaptureId: body.captureId, capturedAt: body.capturedAt, confidence: body.confidence },
      });
      return created;
    });
    return registered({ ...log, vehicle }, gateId, started, 201);
  } catch (err) {
    // Dos envíos simultáneos de la misma captura: el único revierte el segundo.
    if (isUniqueViolation(err)) {
      const original = await prisma.accessLog.findUnique({
        where: { lprDeviceId_lprCaptureId: { lprDeviceId: device.id, lprCaptureId: body.captureId } },
        include: { vehicle: { select: { id: true, plateCipher: true } } },
      });
      if (original) return registered(original, gateId, started);
    }
    throw err;
  }
});
