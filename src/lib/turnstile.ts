import { randomUUID } from "crypto";
import { readEnv, requireSecret } from "./env";

/**
 * Verificación de Cloudflare Turnstile en el servidor (Fase 8, D3).
 *
 * - No envía `remoteip` (D2: la IP no se usa).
 * - Valida success, action, hostname y que el desafío tenga ≤ 300 s.
 * - Si Cloudflare no responde en 3 s, FALLA CERRADO (503 en el endpoint).
 * - Con las claves de prueba de Cloudflare (desarrollo, CI y preview) el
 *   hostname que devuelve no es el de la app, así que no se valida.
 */
export type TurnstileAction = "login" | "register" | "signup" | "forgot" | "reset";
export type TurnstileResult = { ok: true } | { ok: false; reason: "missing" | "invalid" | "unavailable" };

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TEST_SECRETS = ["1x0000000000000000000000000000000AA", "2x0000000000000000000000000000000AA", "3x0000000000000000000000000000000AA"];

function secret() {
  return requireSecret("TURNSTILE_SECRET_KEY", TEST_SECRETS[0]);
}

export function isTestMode() {
  return TEST_SECRETS.includes(secret());
}

function allowedHostnames(): string[] {
  const hosts = new Set<string>();
  const app = readEnv("APP_URL");
  if (app) hosts.add(new URL(app).hostname);
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL) hosts.add(process.env.VERCEL_URL);
  return [...hosts];
}

export async function verifyTurnstile(token: string | undefined, action: TurnstileAction): Promise<TurnstileResult> {
  if (!token || token.length > 2048) return { ok: false, reason: "missing" };
  const body = new URLSearchParams({ secret: secret(), response: token, idempotency_key: randomUUID() });
  let data: { success?: boolean; action?: string; hostname?: string; challenge_ts?: string };
  try {
    const res = await fetch(VERIFY_URL, { method: "POST", body, signal: AbortSignal.timeout(3000) });
    if (!res.ok) return { ok: false, reason: "unavailable" };
    data = await res.json();
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  if (!data.success) return { ok: false, reason: "invalid" };
  if (isTestMode()) return { ok: true };
  if (data.action !== action) return { ok: false, reason: "invalid" };
  if (!data.hostname || !allowedHostnames().includes(data.hostname)) return { ok: false, reason: "invalid" };
  const age = data.challenge_ts ? Date.now() - new Date(data.challenge_ts).getTime() : Infinity;
  if (!(age >= 0 && age <= 300_000)) return { ok: false, reason: "invalid" };
  return { ok: true };
}
