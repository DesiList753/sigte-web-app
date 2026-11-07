import { randomUUID } from "crypto";
import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@prisma/client";
import { requireSecret } from "./env";

const SECRET = new TextEncoder().encode(requireSecret("JWT_SECRET", "dev-only-secret-replace"));
const ISSUER = process.env.JWT_ISSUER ?? "sigte.local";
const AUDIENCE = process.env.JWT_AUDIENCE ?? "sigte.app";

/**
 * Cookie de sesión (Fase 11, RT-08). En producción lleva el prefijo `__Host-`:
 * el navegador la exige Secure, con Path=/ y sin Domain (no la puede fijar un
 * subdominio).
 */
export const COOKIE_NAME = process.env.NODE_ENV === "production" ? "__Host-sigte_session" : "sigte_session";

/** Vigencia de la sesión: 12 h para la operación (GUARD, ADMIN, SUPER_ADMIN) y 7 días para USER. */
export function sessionTtlSeconds(role: Role): number {
  return role === "USER" ? 7 * 24 * 3600 : 12 * 3600;
}

export type SessionPayload = {
  sub: string;
  email: string;
  role: Role;
  name: string;
  organizationId: string | null;
  /** Identificador de sesión emitido por el servidor (Fase 8, limitador de tasa). */
  sid?: string;
};

export async function signToken(payload: SessionPayload): Promise<string> {
  // Fase 8: cada inicio de sesión recibe un sid propio para el limitador de tasa.
  return new SignJWT({ ...payload, sid: payload.sid ?? randomUUID() })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setExpirationTime(Math.floor(Date.now() / 1000) + sessionTtlSeconds(payload.role))
    .sign(SECRET);
}

export async function verifyToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET, { algorithms: ["HS256"], issuer: ISSUER, audience: AUDIENCE });
    return {
      sub: payload.sub as string,
      email: payload.email as string,
      role: payload.role as Role,
      name: payload.name as string,
      organizationId: (payload.organizationId as string | null | undefined) ?? null,
      sid: typeof payload.sid === "string" ? payload.sid : undefined,
    };
  } catch {
    return null;
  }
}
