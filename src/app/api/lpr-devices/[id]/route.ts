import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { jsonError, parseJson, withTenant } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { generateLprKey, lprDeviceJSON } from "@/lib/lpr";

/**
 * Rotación o revocación de la clave de una cámara LPR (Fase 9). Ambas quedan
 * en el AuditLog y en la cadena. Rotar invalida la clave anterior al instante
 * y devuelve la nueva una sola vez; revocar es definitivo.
 */
const patchSchema = z.strictObject({ action: z.enum(["rotate", "revoke"]) });

export const PATCH = withTenant<{ id: string }>(
  async (req, { session, params }) => {
    const parsed = await parseJson(req, patchSchema);
    if (!parsed.ok) return parsed.response;
    const organizationId = session.organizationId;
    const target = await prisma.lprDevice.findFirst({ where: { id: params.id, organizationId } });
    if (!target) return jsonError(404, "Dispositivo no encontrado");
    if (target.revokedAt) return jsonError(409, "El dispositivo ya está revocado");

    const { action } = parsed.data;
    const key = action === "rotate" ? generateLprKey() : null;
    const device = await prisma.$transaction(async (tx) => {
      const updated = await tx.lprDevice.update({
        where: { id: target.id },
        data: key
          ? { keyPrefix: key.keyPrefix, keyHash: key.keyHash }
          : { revokedAt: new Date(), active: false, online: false },
        include: { block: { select: { id: true, name: true } } },
      });
      await recordAudit(tx, {
        organizationId,
        actor: session,
        action: "UPDATE",
        entity: "LPR_DEVICE",
        entityId: target.id,
        detail: { name: target.name, key: action === "rotate" ? "rotada" : "revocada" },
      });
      return updated;
    });
    return NextResponse.json({ device: lprDeviceJSON(device), ...(key ? { apiKey: key.apiKey } : {}) });
  },
  { roles: ["ADMIN"], feature: "LPR" }
);
