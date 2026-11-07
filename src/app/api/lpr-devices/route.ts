import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseJson, withTenant } from "@/lib/api";
import { idParam } from "@/lib/ids";
import { recordAudit } from "@/lib/audit";
import { generateLprKey, lprDeviceJSON } from "@/lib/lpr";

/** Cámaras LPR de la organización (Fase 9). Solo ADMIN y con el plan LPR. */
export const GET = withTenant(
  async (_req, { session }) => {
    const devices = await prisma.lprDevice.findMany({
      where: { organizationId: session.organizationId },
      orderBy: [{ revokedAt: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
      include: { block: { select: { id: true, name: true } } },
    });
    const now = Date.now();
    return NextResponse.json({ devices: devices.map((d) => lprDeviceJSON(d, now)) });
  },
  { roles: ["ADMIN"], feature: "LPR" }
);

const createSchema = z.strictObject({
  name: z.string().trim().min(2).max(60),
  gateLabel: z.string().trim().min(1).max(40),
  blockId: idParam.nullable().optional(),
});

/** Alta: la clave se devuelve UNA sola vez; en la BD queda solo su hash. */
export const POST = withTenant(
  async (req, { session }) => {
    const parsed = await parseJson(req, createSchema);
    if (!parsed.ok) return parsed.response;
    const organizationId = session.organizationId;
    const { name, gateLabel, blockId } = parsed.data;
    if (blockId) {
      const block = await prisma.parkingBlock.findFirst({ where: { id: blockId, organizationId, archivedAt: null }, select: { id: true } });
      if (!block) return jsonError(404, "Bloque no encontrado");
    }
    const { apiKey, keyPrefix, keyHash } = generateLprKey();
    const device = await prisma.$transaction(async (tx) => {
      const created = await tx.lprDevice.create({
        data: { organizationId, name, gateLabel, blockId: blockId ?? null, keyPrefix, keyHash },
        include: { block: { select: { id: true, name: true } } },
      });
      await recordAudit(tx, {
        organizationId,
        actor: session,
        action: "CREATE",
        entity: "LPR_DEVICE",
        entityId: created.id,
        detail: { name, gateLabel },
      });
      return created;
    });
    return NextResponse.json({ device: lprDeviceJSON(device), apiKey }, { status: 201 });
  },
  { roles: ["ADMIN"], feature: "LPR" }
);
