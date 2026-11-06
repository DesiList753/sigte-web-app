import type { NextRequest } from "next/server";
import type { Prisma, SecurityEventType, SecuritySeverity } from "@prisma/client";
import { prisma } from "./prisma";
import { appendChain } from "./audit-chain";
import { pseudonymRef } from "./crypto";

/** Severidad por tipo (Fase 4). HIGH y CRITICAL además se encadenan (Fase 3). */
export const SEVERITY: Record<SecurityEventType, SecuritySeverity> = {
  AUTH_FAILURE: "LOW",
  AUTH_LOCKED: "MEDIUM",
  CAPTCHA_REQUIRED: "LOW",
  CAPTCHA_FAILED: "MEDIUM",
  CAPTCHA_PASSED: "LOW",
  RATE_LIMITED: "MEDIUM",
  GLOBAL_CAPTCHA_ON: "HIGH",
  QR_INVALID: "MEDIUM",
  QR_EXPIRED: "LOW",
  QR_REPLAY: "HIGH",
  RBAC_DENIED: "MEDIUM",
  TENANT_DENIED: "MEDIUM",
  LPR_KEY_INVALID: "HIGH",
  LPR_OFFLINE: "MEDIUM",
  LPR_ONLINE: "LOW",
  PII_VIEW: "HIGH",
  STOLEN_VEHICLE_ACCESS_ATTEMPT: "CRITICAL",
  ACCESS_OVERRIDDEN: "HIGH",
  DRIVER_VERIFY_FAILED: "LOW",
};

export type SecurityEventInput = {
  type: SecurityEventType;
  organizationId?: string | null;
  /** Referencia HMAC de la sesión, la misma que usa el limitador (session-id.ts). */
  sessionRef?: string | null;
  /** Identificadores en claro: se convierten aquí en referencias HMAC y nunca se guardan. */
  userId?: string | null;
  ip?: string | null;
  route: string;
  /** Solo códigos normalizados, ids opacos y conteos. Nunca correos, RUT, patentes ni nombres. */
  detail?: Prisma.InputJsonObject;
  severity?: SecuritySeverity;
};

/** IP del cliente según el proxy de Vercel; solo se usa para la referencia forense. */
export function clientIp(req: Pick<NextRequest, "headers">): string | null {
  const forwarded = req.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
}

/**
 * Registra un evento de seguridad. Es best-effort: un fallo al registrar nunca
 * rompe la petición (ni abre ni bloquea una barrera).
 */
export async function recordSecurityEvent(input: SecurityEventInput): Promise<void> {
  const severity = input.severity ?? SEVERITY[input.type];
  const data = {
    type: input.type,
    severity,
    organizationId: input.organizationId ?? null,
    sessionRef: input.sessionRef ?? null,
    actorRef: input.userId ? pseudonymRef("actor", input.userId) : null,
    ipRef: input.ip ? pseudonymRef("ip", input.ip) : null,
    route: input.route,
    detail: input.detail,
  };
  try {
    if (severity === "HIGH" || severity === "CRITICAL") {
      await prisma.$transaction(async (tx) => {
        const event = await tx.securityEvent.create({ data });
        await appendChain(tx, {
          eventType: "SECURITY_EVENT",
          organizationId: data.organizationId,
          actorRef: data.actorRef ?? pseudonymRef("actor", "anonymous"),
          subjectRef: event.id,
          payload: { type: data.type, severity, route: data.route, detail: data.detail ?? null },
        });
      });
    } else {
      await prisma.securityEvent.create({ data });
    }
  } catch (err) {
    if (process.env.NODE_ENV !== "test") console.error("No se pudo registrar el evento de seguridad", input.type, err);
  }
}

/** Atajo con los datos de una petición. */
export function securityEventFrom(
  req: NextRequest,
  input: Omit<SecurityEventInput, "route" | "ip">
): Promise<void> {
  return recordSecurityEvent({ ...input, route: req.nextUrl.pathname, ip: clientIp(req) });
}
