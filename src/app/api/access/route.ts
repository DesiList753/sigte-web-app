import { NextResponse } from "next/server";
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

const logSchema = z.object({
  plate: z.string().optional(),
  vehicleId: idParam.optional(),
  qrToken: z.string().optional(),
  credentialId: z.string().optional(),
  method: z.enum(["PLATE", "QR", "CARD", "MANUAL"]),
  direction: z.enum(["IN", "OUT"]),
  blockId: idParam.optional(),
  note: z.string().optional(),
});

export const POST = withTenant(
  async (req, { session }) => {
    const parsed = await parseJson(req, logSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const organizationId = session.organizationId;

    const blocked = body.qrToken || body.method === "QR" ? featureBlock(session.plan, "QR") : null;
    if (blocked) return planError(blocked);

    let vehicle = null;
    if (body.vehicleId) {
      vehicle = await prisma.vehicle.findFirst({ where: { id: body.vehicleId, organizationId, archivedAt: null } });
    } else if (body.plate) {
      vehicle = await prisma.vehicle.findUnique({ where: plateWhere(organizationId, body.plate) });
    } else if (body.qrToken) {
      const verified = verifyQrToken(body.qrToken);
      if (!verified.ok) {
        return jsonError(400, verified.error === "expirado" ? "QR expirado (válido por 5 minutos)" : "QR inválido");
      }
      vehicle = await prisma.vehicle.findFirst({ where: { id: verified.vehicleId, organizationId, archivedAt: null } });
    } else if (body.credentialId) {
      const member = await memberByCredential(organizationId, body.credentialId);
      if (member) {
        vehicle = await prisma.vehicle.findFirst({
          where: { ownerId: member.userId, organizationId, archivedAt: null },
          orderBy: { createdAt: "desc" },
        });
      }
    }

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
    const log = await prisma.$transaction(async (tx) => {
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
          note: body.note ?? warning,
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
      await sealAccess(tx, created, { actorRef: actorRef(session.sub) });
      return created;
    });

    return NextResponse.json(
      { log: { ...log, vehicle: toVehicleJSON(vehicle, session.role === "GUARD" ? "masked" : "full") }, authorized: vehicle.authorized, warning },
      { status: 201 }
    );
  },
  { roles: ["GUARD", "ADMIN"] }
);
