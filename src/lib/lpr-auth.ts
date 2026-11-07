import type { NextRequest } from "next/server";
import type { LprDevice } from "@prisma/client";
import { prisma } from "./prisma";
import { jsonError } from "./api";
import { LPR_KEY_HEADER, lprKeyMatches, lprKeyPrefix } from "./lpr";
import { securityEventFrom } from "./security-events";

export type LprDeviceContext = { device: LprDevice; organizationId: string };

/**
 * Autenticación de una cámara LPR (Fase 9). La cámara no tiene sesión de
 * usuario: presenta su clave en `X-LPR-API-Key`. Se busca por prefijo, se
 * compara el hash en tiempo constante y se exige dispositivo activo, sin
 * revocar, organización ACTIVE y plan con LPR. Cualquier fallo responde 401
 * (sin decir cuál) y registra LPR_KEY_INVALID (HIGH, encadenado).
 */
export function withLprDevice(handler: (req: NextRequest, ctx: LprDeviceContext) => Promise<Response>) {
  return async (req: NextRequest) => {
    const raw = req.headers.get(LPR_KEY_HEADER);
    const prefix = lprKeyPrefix(raw);
    const device = prefix
      ? await prisma.lprDevice.findUnique({
          where: { keyPrefix: prefix },
          include: { organization: { select: { status: true, plan: { select: { features: true } } } } },
        })
      : null;

    let reason: string | null = null;
    if (!device) reason = raw ? "UNKNOWN_KEY" : "MISSING_KEY";
    else if (!lprKeyMatches(raw!, device.keyHash)) reason = "BAD_KEY";
    else if (device.revokedAt || !device.active) reason = "REVOKED";
    else if (device.organization.status !== "ACTIVE") reason = "ORG_SUSPENDED";
    else if (!device.organization.plan.features.includes("LPR")) reason = "PLAN_WITHOUT_LPR";

    if (reason || !device) {
      await securityEventFrom(req, {
        type: "LPR_KEY_INVALID",
        organizationId: device?.organizationId ?? null,
        userId: device?.id ?? null,
        detail: { reason: reason ?? "UNKNOWN_KEY" },
      });
      return jsonError(401, "Clave de dispositivo inválida");
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { organization, ...plain } = device;
    return handler(req, { device: plain, organizationId: device.organizationId });
  };
}
