import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { idParam } from "@/lib/ids";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { memberByCredential } from "@/lib/members";
import { jsonError, parseJson, planError, withTenant } from "@/lib/api";
import { findBlockingEventForBlock } from "@/lib/events";
import { featureBlock } from "@/lib/plan";
import { verifyQrToken } from "@/lib/qr";
import { actorRef, sealAccess } from "@/lib/audit";
import { maskedPlateOf, plateWhere, toVehicleJSON } from "@/lib/pii";
import { maskName } from "@/lib/masking";
import { securityEventFrom } from "@/lib/security-events";
import { isUniqueViolation } from "@/lib/db-errors";
import type { TenantSession } from "@/lib/auth";
import { tenantSessionRef } from "@/lib/session-id";

export const GET = withTenant(async (req, { session }) => {
  const url = new URL(req.url);
  const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "50", 10), 500);
  const format = url.searchParams.get("format");
  const blocked = format === "csv" ? featureBlock(session.plan, "REPORTS") : null;
  if (blocked) return planError(blocked);

  const where: Prisma.AccessLogWhereInput = { organizationId: session.organizationId };
  if (session.role === "USER") {
    where.vehicle = { ownerId: session.sub };
  }

  const logs = await prisma.accessLog.findMany({
    where,
    orderBy: { timestamp: "desc" },
    take: limit,
    include: {
      vehicle: { include: { owner: { select: { id: true, name: true } } } },
      guard: { select: { id: true, name: true } },
      block: { select: { id: true, name: true } },
    },
  });

  // Fase 5/7: patente descifrada en el servidor; el guardia la recibe enmascarada
  // y con el dueño como "Nombre I.".
  const guardView = session.role === "GUARD";
  const view = logs.map(({ vehicle, ...l }) => {
    const v = toVehicleJSON(vehicle, guardView ? "masked" : "full");
    return { ...l, vehicle: { ...v, owner: v.owner && { ...v.owner, name: guardView ? maskName(v.owner.name) : v.owner.name } } };
  });

  if (format === "csv") {
    const headers = ["timestamp", "plate", "owner", "method", "direction", "block", "guard", "authorized", "note"];
    const rows = view.map((l) => [
      l.timestamp.toISOString(),
      l.vehicle.plate,
      l.vehicle.owner?.name ?? "",
      l.method,
      l.direction,
      l.block?.name ?? "",
      l.guard?.name ?? "",
      l.authorized ? "Autorizado" : "Rechazado",
      l.note ?? "",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(","))].join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: { "Content-Type": "text/csv", "Content-Disposition": "attachment; filename=\"bitacora.csv\"" },
    });
  }

  return NextResponse.json({ logs: view });
});

const common = { direction: z.enum(["IN", "OUT"]), blockId: idParam.optional() };

/**
 * Registro de acceso (Fase 6). Cada método exige su credencial y nada más:
 * con QR se exige el token (se vuelve a verificar y se consume) y no se acepta
 * un vehicleId, que permitiría saltarse el control anti-replay (defecto 2).
 * La nota es obligatoria solo en los ingresos manuales (D9).
 */
const accessSchema = z
  .discriminatedUnion("method", [
    z.strictObject({ method: z.literal("QR"), qrToken: z.string().min(1).max(1024), ...common }),
    z.strictObject({ method: z.literal("PLATE"), plate: z.string().min(4).max(12), ...common }),
    z.strictObject({ method: z.literal("CARD"), credentialId: z.string().min(1).max(64), ...common }),
    z.strictObject({ method: z.literal("MANUAL"), vehicleId: idParam, note: z.string().trim().min(5).max(280).optional(), ...common }),
  ])
  .refine((b) => b.method !== "MANUAL" || b.direction === "OUT" || !!b.note, {
    path: ["note"],
    message: "Indica el motivo del ingreso manual (mínimo 5 caracteres)",
  });

type AccessBody = z.infer<typeof accessSchema>;

class QrReplay extends Error {}

async function findVehicle(body: AccessBody, organizationId: string, qrVehicleId?: string) {
  switch (body.method) {
    case "QR":
      return prisma.vehicle.findFirst({ where: { id: qrVehicleId, organizationId, archivedAt: null } });
    case "PLATE":
      return prisma.vehicle.findUnique({ where: plateWhere(organizationId, body.plate) });
    case "MANUAL":
      return prisma.vehicle.findFirst({ where: { id: body.vehicleId, organizationId, archivedAt: null } });
    case "CARD": {
      const member = await memberByCredential(organizationId, body.credentialId);
      if (!member) return null;
      return prisma.vehicle.findFirst({
        where: { ownerId: member.userId, organizationId, archivedAt: null },
        orderBy: { createdAt: "desc" },
      });
    }
  }
}

export const POST = withTenant(
  async (req, { session }) => {
    const parsed = await parseJson(req, accessSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const organizationId = session.organizationId;

    let qr: Extract<Awaited<ReturnType<typeof verifyQrToken>>, { ok: true }> | null = null;
    if (body.method === "QR") {
      const blocked = featureBlock(session.plan, "QR");
      if (blocked) return planError(blocked);
      const verified = await verifyQrToken(body.qrToken, organizationId);
      if (!verified.ok) {
        // 422 y no 401: en la PWA, 401 significa sesión expirada y redirige al login.
        const expired = verified.error === "expirado";
        await securityEventFrom(req, {
          type: expired ? "QR_EXPIRED" : "QR_INVALID",
          organizationId,
          userId: session.sub,
          sessionRef: tenantSessionRef(session),
          detail: { reason: verified.error },
        });
        return jsonError(422, expired ? "QR expirado (válido por 5 minutos)" : "QR inválido", {
          code: expired ? "QR_EXPIRED" : "QR_INVALID",
        });
      }
      qr = verified;
    }

    const vehicle = await findVehicle(body, organizationId, qr?.vehicleId);
    if (!vehicle) return jsonError(404, "Vehículo no encontrado");

    let blockToAssign = body.blockId ?? null;
    if (body.direction === "IN" && !blockToAssign) {
      const org = await prisma.organization.findUnique({
        where: { id: organizationId },
        select: { defaultBlockId: true },
      });
      blockToAssign = org?.defaultBlockId ?? null;
    }

    if (blockToAssign) {
      const block = await prisma.parkingBlock.findFirst({ where: { id: blockToAssign, organizationId, archivedAt: null } });
      if (!block) return jsonError(404, "Bloque no encontrado");
      if (body.direction === "IN") {
        if (block.active === false) {
          return jsonError(409, `El bloque ${block.name} tiene el ingreso desactivado`);
        }
        const blockingEvent = await findBlockingEventForBlock(organizationId, block.id);
        if (blockingEvent) {
          return jsonError(409, `Ingreso cerrado en ${block.name} por evento: ${blockingEvent.title}`);
        }
        const occupied = await prisma.vehicle.count({ where: { currentBlockId: block.id } });
        if (occupied >= block.capacity) {
          return jsonError(409, `Bloque ${block.name} lleno (${occupied}/${block.capacity})`);
        }
      }
    }

    let warning: string | undefined;
    if (body.direction === "IN" && !vehicle.authorized) {
      warning = "Vehículo no autorizado. Acceso registrado con advertencia.";
    }

    const title = body.direction === "IN" ? "Ingreso registrado" : "Salida registrada";
    // Acceso, ubicación, aviso al dueño y eslabón de la cadena en una sola transacción (Fase 3).
    const note = body.method === "MANUAL" ? body.note : undefined;
    let log;
    try {
      log = await prisma.$transaction(async (tx) => {
      // Consumo atómico del QR: si dos registros usan el mismo token, el único
      // sobre jti hace fallar al segundo y se revierte todo (no queda acceso).
      if (qr) {
        try {
          await tx.usedNonce.create({
            data: {
              jti: qr.jti,
              organizationId,
              vehicleId: qr.vehicleId,
              guardRef: actorRef(session.sub),
              expiresAt: qr.expiresAt,
            },
          });
        } catch (err) {
          if (isUniqueViolation(err)) throw new QrReplay();
          throw err;
        }
      }
      const created = await tx.accessLog.create({
        data: {
          organizationId,
          vehicleId: vehicle.id,
          userId: vehicle.ownerId,
          guardId: session.sub,
          method: body.method,
          direction: body.direction,
          blockId: blockToAssign,
          authorized: vehicle.authorized,
          note: note ?? warning,
        },
        include: { block: true },
      });
      await tx.vehicle.update({
        where: { id: vehicle.id },
        data: { currentBlockId: body.direction === "IN" ? blockToAssign : null },
      });
      // La notificación nunca lleva la patente en claro (Fase 5).
      const plate = maskedPlateOf(vehicle);
      const message =
        body.direction === "IN"
          ? `Vehículo ${plate} ingresó${created.block ? ` a ${created.block.name}` : ""}.`
          : `Vehículo ${plate} salió.`;
      await tx.notification.create({ data: { organizationId, userId: vehicle.ownerId, title, message } });
      await sealAccess(tx, created, { actorRef: actorRef(session.sub), extra: qr ? { qrJti: qr.jti } : {} });
      return created;
      });
    } catch (err) {
      if (err instanceof QrReplay) return qrReplay(req, session);
      throw err;
    }

    return NextResponse.json(
      { log: { ...log, vehicle: toVehicleJSON(vehicle, session.role === "GUARD" ? "masked" : "full") }, authorized: vehicle.authorized, warning },
      { status: 201 }
    );
  },
  { roles: ["GUARD", "ADMIN"], rateLimit: "ACCESS" }
);

/** Reutilización de un QR ya consumido (Fase 6): 409, evento HIGH y aviso si se repite. */
async function qrReplay(req: NextRequest, session: TenantSession) {
  await securityEventFrom(req, {
    type: "QR_REPLAY",
    organizationId: session.organizationId,
    userId: session.sub,
    sessionRef: tenantSessionRef(session),
  });
  // ≥ 5 reutilizaciones en 5 min desde la misma cuenta de guardia: aviso a los ADMIN.
  const recent = await prisma.securityEvent.count({
    where: { type: "QR_REPLAY", actorRef: actorRef(session.sub), createdAt: { gte: new Date(Date.now() - 5 * 60_000) } },
  });
  if (recent === REPLAY_ALERT_THRESHOLD) {
    const admins = await prisma.membership.findMany({
      where: { organizationId: session.organizationId, role: "ADMIN", active: true },
      select: { userId: true },
    });
    await prisma.notification.createMany({
      data: admins.map((a) => ({
        organizationId: session.organizationId,
        userId: a.userId,
        kind: "SYSTEM" as const,
        title: "Reutilización repetida de códigos QR",
        message: `Se detectaron ${REPLAY_ALERT_THRESHOLD} intentos de reutilizar códigos QR en 5 minutos desde una misma cuenta de guardia. Revisa la bitácora de seguridad.`,
      })),
    });
  }
  return jsonError(409, "Este código QR ya fue utilizado", { code: "QR_REPLAY" });
}

const REPLAY_ALERT_THRESHOLD = 5;
