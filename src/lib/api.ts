import { NextRequest, NextResponse } from "next/server";
import type { ZodSchema } from "zod";
import type { PlanFeature } from "@prisma/client";
import type { Account } from "./actor";
import {
  asTenant,
  getSessionFromRequest,
  resolveAccount,
  resolveActor,
  type TenantRole,
  type TenantSession,
} from "./auth";
import { featureBlock, type PlanBlock } from "./plan";
import { invalidIdParam } from "./ids";
import { securityEventFrom } from "./security-events";
import type { SessionPayload } from "./jwt";
import { tenantSessionRef } from "./session-id";
import { consume, type Tier } from "./rate-limit";

export type TenantHandler<T = unknown> = (
  req: NextRequest,
  ctx: { session: TenantSession; params: T }
) => Promise<Response> | Response;

export type PlatformSession = { sub: string; email: string; name: string };

export type PlatformHandler<T = unknown> = (
  req: NextRequest,
  ctx: { session: PlatformSession; params: T }
) => Promise<Response> | Response;

export function withTenant<T = Record<string, never>>(
  handler: TenantHandler<T>,
  opts?: { roles?: TenantRole[]; feature?: PlanFeature; rateLimit?: Tier }
) {
  return async (req: NextRequest, ctx: { params: Promise<T> }) => {
    const token = await getSessionFromRequest(req);
    const actor = await resolveActor(token);
    if (!actor) {
      // Token válido pero membresía inactiva, rol cambiado u organización ajena.
      if (token) await denied(req, "TENANT_DENIED", token, "SESSION_REVOKED");
      return jsonError(401, "No autenticado");
    }
    const tenant = asTenant(actor);
    const session = tenant && { ...tenant, sid: token?.sid };
    if (!session) {
      await denied(req, "TENANT_DENIED", token!, "NOT_A_TENANT");
      return jsonError(403, "Acceso denegado");
    }
    if (actor.organization?.status !== "ACTIVE") {
      await denied(req, "TENANT_DENIED", token!, "ORG_SUSPENDED");
      return jsonError(403, "La cuenta de tu organización está suspendida", { code: "ORG_SUSPENDED" });
    }
    if (opts?.roles && !opts.roles.includes(session.role)) {
      await denied(req, "RBAC_DENIED", token!, session.role);
      return jsonError(403, "Acceso denegado para el rol " + session.role);
    }
    const blocked = opts?.feature ? featureBlock(session.plan, opts.feature) : null;
    if (blocked) return planError(blocked);
    // Fase 8: cuota por sesión y tipo de endpoint (el guardia nunca recibe CAPTCHA).
    if (opts?.rateLimit) {
      const limited = await rateLimited(req, opts.rateLimit, session, session.organizationId);
      if (limited) return limited;
    }
    const resolvedParams = ctx?.params ? await ctx.params : ({} as T);
    if (invalidIdParam(resolvedParams as Record<string, unknown>)) return jsonError(400, "Identificador inválido");
    return handler(req, { session, params: resolvedParams });
  };
}

/** RBAC_DENIED / TENANT_DENIED (Fase 4). El rol o motivo va como código, sin datos personales. */
function denied(req: NextRequest, type: "RBAC_DENIED" | "TENANT_DENIED", token: SessionPayload, reason: string) {
  return securityEventFrom(req, {
    type,
    organizationId: token.organizationId,
    userId: token.sub,
    sessionRef: tenantSessionRef(token),
    detail: { reason, method: req.method },
  });
}

/** Cuota por sesión (Fase 8); null si la petición puede seguir. */
async function rateLimited(req: NextRequest, tier: Tier, who: { sid?: string; sub: string }, organizationId: string | null) {
  const ref = tenantSessionRef(who);
  const quota = await consume(tier, ref);
  if (quota.allowed) return null;
  await securityEventFrom(req, {
    type: "RATE_LIMITED",
    organizationId,
    userId: who.sub,
    sessionRef: ref,
    detail: { tier },
  });
  return NextResponse.json(
    { error: "Demasiadas solicitudes. Espera un momento e intenta de nuevo.", code: "RATE_LIMITED" },
    { status: 429, headers: { "Retry-After": String(quota.retryAfter) } }
  );
}

export function credentialsOff() {
  return jsonError(403, "Tu organización no tiene activado el acceso con credencial", { code: "CREDENTIALS_OFF" });
}

export function planError(block: PlanBlock) {
  return jsonError(403, block.message, block.extra);
}

export function withPlatform<T = Record<string, never>>(handler: PlatformHandler<T>) {
  return async (req: NextRequest, ctx: { params: Promise<T> }) => {
    const token = await getSessionFromRequest(req);
    const actor = await resolveActor(token);
    if (!actor) {
      if (token) await denied(req, "TENANT_DENIED", token, "SESSION_REVOKED");
      return jsonError(401, "No autenticado");
    }
    if (actor.role !== "SUPER_ADMIN") {
      await denied(req, "RBAC_DENIED", token!, actor.role);
      return jsonError(403, "Acceso denegado");
    }
    const resolvedParams = ctx?.params ? await ctx.params : ({} as T);
    if (invalidIdParam(resolvedParams as Record<string, unknown>)) return jsonError(400, "Identificador inválido");
    return handler(req, {
      session: { sub: actor.id, email: actor.email, name: actor.name },
      params: resolvedParams,
    });
  };
}

export type AccountHandler<T = unknown> = (
  req: NextRequest,
  ctx: { account: Account; params: T }
) => Promise<Response> | Response;

/**
 * Rutas de la cuenta personal (sin organización activa): unirse a una
 * organización o aceptar una invitación. Mismos controles que withTenant:
 * evento de seguridad si la sesión ya no es válida, ids validados y cuota.
 */
export function withAccount<T = Record<string, never>>(handler: AccountHandler<T>, opts?: { rateLimit?: Tier }) {
  return async (req: NextRequest, ctx: { params: Promise<T> }) => {
    const token = await getSessionFromRequest(req);
    const account = await resolveAccount(token);
    if (!account) {
      if (token) await denied(req, "TENANT_DENIED", token, "SESSION_REVOKED");
      return jsonError(401, "No autenticado");
    }
    if (opts?.rateLimit) {
      const limited = await rateLimited(req, opts.rateLimit, { sid: token?.sid, sub: account.id }, null);
      if (limited) return limited;
    }
    const resolvedParams = ctx?.params ? await ctx.params : ({} as T);
    if (invalidIdParam(resolvedParams as Record<string, unknown>)) return jsonError(400, "Identificador inválido");
    return handler(req, { account, params: resolvedParams });
  };
}

export function jsonError(status: number, message: string, extra?: unknown) {
  return NextResponse.json({ error: message, ...(extra as object) }, { status });
}

type Parsed<T> = { ok: true; data: T } | { ok: false; response: NextResponse };

export function validate<T>(raw: unknown, schema: ZodSchema<T>): Parsed<T> {
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, data: result.data };
  return {
    ok: false,
    response: NextResponse.json({ error: "Payload inválido", issues: result.error.issues }, { status: 400 }),
  };
}

export async function parseJson<T>(req: NextRequest, schema: ZodSchema<T>): Promise<Parsed<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, response: jsonError(400, "JSON mal formado") };
  }
  return validate(raw, schema);
}
