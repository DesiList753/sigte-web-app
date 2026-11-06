import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { key } from "./keys";
import { pseudonymRef } from "./crypto";
import type { SessionPayload } from "./jwt";

/**
 * Identificador de sesión del limitador de tasa (Fase 8, D2). Nunca se acepta
 * un identificador aportado por el cliente (el antiguo x-session-id permitía
 * rotar la cuota a voluntad):
 *   - sesión autenticada: claim `sid` del JWT verificado;
 *   - sesión anónima: cookie firmada con HMAC que emite proxy.ts en las páginas
 *     públicas de autenticación.
 * Sin ninguna de las dos, la sesión es de mayor riesgo y siempre se exige CAPTCHA.
 */
export const ANON_COOKIE = process.env.NODE_ENV === "production" ? "__Host-sigte_anon" : "sigte_anon";
export const ANON_TTL_S = 30 * 60;

function mac(id: string) {
  return createHmac("sha256", key("ANON_COOKIE_KEY")).update(`anon:${id}`).digest("base64url").slice(0, 32);
}

export function newAnonCookieValue(): string {
  const id = randomUUID();
  return `${id}.${mac(id)}`;
}

/** Devuelve el id si la firma es válida; si no, null (se trata como ausente). */
export function verifyAnonCookie(value: string | undefined | null): string | null {
  if (!value) return null;
  const [id, sig] = value.split(".");
  if (!id || !sig || !/^[0-9a-f-]{36}$/.test(id)) return null;
  const a = Buffer.from(sig);
  const b = Buffer.from(mac(id));
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

export function anonCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: ANON_TTL_S,
  };
}

/** Referencia HMAC de la sesión, o null si no hay una sesión emitida por el servidor. */
export function sessionRefFrom(req: Pick<NextRequest, "cookies">, session?: Pick<SessionPayload, "sid"> | null): string | null {
  if (session?.sid) return pseudonymRef("session", `sid:${session.sid}`);
  const anon = verifyAnonCookie(req.cookies.get(ANON_COOKIE)?.value);
  return anon ? pseudonymRef("session", `anon:${anon}`) : null;
}

/** Referencia para cuotas de un usuario autenticado (sid, o el usuario si el token es anterior a la Fase 8). */
export function tenantSessionRef(session: { sid?: string; sub: string }): string {
  return pseudonymRef("session", session.sid ? `sid:${session.sid}` : `user:${session.sub}`);
}
