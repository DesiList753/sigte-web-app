import { NextResponse } from "next/server";
import { z } from "zod";
import { idParam } from "@/lib/ids";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { jsonError, parseJson, planError, withTenant } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { memberByCredential, ownerSelect, withFlatOwner } from "@/lib/members";
import { limitBlock } from "@/lib/plan";
import { isUuid } from "@/lib/ids";
import { plateIndexFor, plateWhere, toGuardVerdict, toVehicleJSON, vehicleCreateData } from "@/lib/pii";
import { looksLikePlate, maskPlate } from "@/lib/masking";

export const GET = withTenant(async (req, { session }) => {
  const url = new URL(req.url);
  const q = url.searchParams.get("q")?.trim();
  const plate = url.searchParams.get("plate")?.trim();
  const credential = url.searchParams.get("credential")?.trim();
  const inside = url.searchParams.get("inside") === "true";
  const blockId = url.searchParams.get("blockId");
  if (blockId && !isUuid(blockId)) return jsonError(400, "Identificador inválido");
  const organizationId = session.organizationId;

  const where: Prisma.VehicleWhereInput = { organizationId, archivedAt: null };
  if (session.role === "USER") where.ownerId = session.sub;
  if (inside) where.currentBlockId = { not: null };
  if (blockId) where.currentBlockId = blockId;
  const include = { owner: { select: ownerSelect(organizationId) }, currentBlock: true } as const;

  // Fase 7 (RT-03, D8): el guardia solo busca por patente o credencial EXACTAS
  // (nunca por nombre ni correo) o lista lo que está dentro del estacionamiento,
  // y recibe veredictos minimizados.
  // Las pantallas de caseta piden view=guard: también un ADMIN que atiende la
  // caseta recibe la vista minimizada.
  if (session.role === "GUARD" || (session.role === "ADMIN" && url.searchParams.get("view") === "guard")) {
    const term = plate ?? q;
    if (term && looksLikePlate(term)) {
      where.plateIndex = plateIndexFor(organizationId, term);
    } else if (credential || term) {
      const member = await memberByCredential(organizationId, (credential ?? term)!);
      if (!member) return NextResponse.json({ vehicles: [] });
      where.ownerId = member.userId;
    } else if (!inside) {
      return jsonError(400, "Busca por patente o credencial");
    }
    const vehicles = await prisma.vehicle.findMany({ where, orderBy: { createdAt: "desc" }, include, take: 200 });
    return NextResponse.json({ vehicles: vehicles.map((v) => toGuardVerdict(v)) });
  }

  // Fase 5 (D1): la patente cifrada solo admite búsqueda EXACTA por índice ciego.
  // Se eliminan las búsquedas parciales por patente, correo y RUT.
  if (q) {
    const byName = { owner: { name: { contains: q, mode: "insensitive" as const } } };
    where.OR = looksLikePlate(q) ? [{ plateIndex: plateIndexFor(organizationId, q) }, byName] : [byName];
  } else if (plate) {
    where.plateIndex = plateIndexFor(organizationId, plate);
  }

  const vehicles = await prisma.vehicle.findMany({ where, orderBy: { createdAt: "desc" }, include });
  return NextResponse.json({ vehicles: vehicles.map((v) => toVehicleJSON(withFlatOwner(v))) });
});

const createSchema = z.object({
  plate: z.string().refine(looksLikePlate, "Patente inválida (4 a 8 letras y números)"),
  make: z.string().optional(),
  model: z.string().optional(),
  color: z.string().optional(),
  ownerId: idParam.optional(),
  authorized: z.boolean().optional(),
});

export const POST = withTenant(async (req, { session }) => {
  const parsed = await parseJson(req, createSchema);
  if (!parsed.ok) return parsed.response;
  const data = parsed.data;
  const organizationId = session.organizationId;

  let ownerId = session.sub;
  if (session.role === "ADMIN" && data.ownerId) {
    const member = await prisma.membership.findUnique({
      where: { userId_organizationId: { userId: data.ownerId, organizationId } },
      select: { userId: true },
    });
    if (!member) return jsonError(404, "Dueño no encontrado");
    ownerId = member.userId;
  }

  const existing = await prisma.vehicle.findUnique({ where: plateWhere(organizationId, data.plate) });
  if (existing) return jsonError(409, "Patente ya registrada");

  const limited = await limitBlock(organizationId, session.plan, "vehicles");
  if (limited) return planError(limited);

  const vehicle = await prisma.$transaction(async (tx) => {
    const created = await tx.vehicle.create({
      data: {
        organizationId,
        ...vehicleCreateData(organizationId, data.plate),
        make: data.make,
        model: data.model,
        color: data.color,
        authorized: session.role === "USER" ? undefined : data.authorized,
        ownerId,
      },
      include: { owner: { select: { id: true, name: true, email: true } } },
    });
    await recordAudit(tx, {
      organizationId,
      actor: session,
      action: "CREATE",
      entity: "VEHICLE",
      entityId: created.id,
      detail: { vehicleId: created.id, plate: maskPlate(data.plate) },
    });
    return created;
  });
  return NextResponse.json({ vehicle: toVehicleJSON(vehicle) }, { status: 201 });
});
