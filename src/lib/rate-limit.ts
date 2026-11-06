import { prisma } from "./prisma";
import { pseudonymRef } from "./crypto";

/**
 * Limitación de tasa por capas y SIN usar la IP (Fase 8, RT-07, D2).
 *
 * La red universitaria comparte IP públicas (NAT), así que la IP nunca es
 * criterio. Capas:
 *   1. Sesión: identificador emitido y firmado por el servidor (claim `sid` del
 *      JWT o cookie anónima firmada). ≥ 2 fallos consecutivos → CAPTCHA.
 *   2. Cuenta: HMAC del correo. ≥ 2 fallos → CAPTCHA desde cualquier sesión;
 *      ≥ 10 → bloqueo temporal de 15 min. Aplica también a correos inexistentes.
 *   3. Global adaptativa: ≥ 30 fallos en 60 s en la plataforma → CAPTCHA para
 *      todos durante 10 min.
 *   4. Cuotas por sesión y tipo de endpoint (429 + Retry-After).
 * Los fallos se reinician al tener éxito.
 */

export const TIERS = {
  AUTH: { limit: 10, windowMs: 60_000 },
  QR: { limit: 10, windowMs: 60_000 },
  ACCESS: { limit: 60, windowMs: 60_000 },
  LPR: { limit: 120, windowMs: 60_000 },
  EXPORT: { limit: 5, windowMs: 60_000 },
  IMPORT: { limit: 5, windowMs: 60_000 },
} as const;
export type Tier = keyof typeof TIERS;

export const CAPTCHA_AFTER = 2;
export const ACCOUNT_LOCK_AFTER = 10;
export const ACCOUNT_WINDOW_MS = 15 * 60_000;
const SESSION_WINDOW_MS = 15 * 60_000;
export const GLOBAL_CAPTCHA_THRESHOLD = Number(process.env.GLOBAL_CAPTCHA_THRESHOLD ?? 30);
const GLOBAL_WINDOW_MS = 60_000;
const GLOBAL_CAPTCHA_MS = 10 * 60_000;

/**
 * Incremento atómico en una sola sentencia (ventana fija). Devuelve el conteo
 * y el inicio de la ventana vigente.
 */
async function increment(key: string, windowMs: number, by = 1): Promise<{ count: number; windowStart: Date }> {
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  const rows = await prisma.$queryRaw<{ count: number; windowStart: Date }[]>`
    INSERT INTO "RateLimitCounter"(key, "windowStart", count, "updatedAt")
    VALUES (${key}, ${windowStart}, ${by}, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN "RateLimitCounter"."windowStart" = EXCLUDED."windowStart"
                   THEN "RateLimitCounter".count + ${by} ELSE ${by} END,
      "windowStart" = EXCLUDED."windowStart",
      "updatedAt" = now()
    RETURNING count, "windowStart"`;
  return { count: Number(rows[0].count), windowStart: rows[0].windowStart };
}

async function read(key: string, windowMs: number): Promise<number> {
  const row = await prisma.rateLimitCounter.findUnique({ where: { key } });
  if (!row) return 0;
  const current = new Date(Math.floor(Date.now() / windowMs) * windowMs);
  return row.windowStart.getTime() === current.getTime() ? row.count : 0;
}

/** Cuota por sesión (capa 4). */
export async function consume(tier: Tier, sessionRef: string): Promise<{ allowed: boolean; retryAfter: number; count: number }> {
  const { limit, windowMs } = TIERS[tier];
  const { count, windowStart } = await increment(`rl:${tier}:${sessionRef}`, windowMs);
  const retryAfter = Math.max(1, Math.ceil((windowStart.getTime() + windowMs - Date.now()) / 1000));
  return { allowed: count <= limit, retryAfter, count };
}

/** Referencia de la cuenta (capa 2): HMAC del correo normalizado. */
export function accountRefFor(email: string): string {
  return pseudonymRef("account", email.trim().toLowerCase());
}

export type FailureState = { session: number; account: number; global: number; globalCaptchaOn: boolean; lockedForMs: number };

/** Registra un fallo de autenticación en las tres capas. */
export async function recordFailure(refs: { sessionRef: string | null; accountRef?: string }): Promise<FailureState & { globalTripped: boolean }> {
  const [session, account, global] = await Promise.all([
    refs.sessionRef ? increment(`fail:sess:${refs.sessionRef}`, SESSION_WINDOW_MS) : Promise.resolve({ count: 0, windowStart: new Date() }),
    refs.accountRef ? increment(`fail:acct:${refs.accountRef}`, ACCOUNT_WINDOW_MS) : Promise.resolve({ count: 0, windowStart: new Date() }),
    increment("fail:global", GLOBAL_WINDOW_MS),
  ]);
  let globalTripped = false;
  if (global.count === GLOBAL_CAPTCHA_THRESHOLD) {
    await increment("flag:global_captcha", GLOBAL_CAPTCHA_MS);
    globalTripped = true;
  }
  const lockedForMs =
    account.count >= ACCOUNT_LOCK_AFTER ? Math.max(1, account.windowStart.getTime() + ACCOUNT_WINDOW_MS - Date.now()) : 0;
  return {
    session: session.count,
    account: account.count,
    global: global.count,
    globalCaptchaOn: globalTripped || (await read("flag:global_captcha", GLOBAL_CAPTCHA_MS)) > 0,
    lockedForMs,
    globalTripped,
  };
}

/** Éxito: reinicia los fallos consecutivos de la sesión y la cuenta. */
export async function resetFailures(refs: { sessionRef: string | null; accountRef?: string }) {
  const keys = [refs.sessionRef && `fail:sess:${refs.sessionRef}`, refs.accountRef && `fail:acct:${refs.accountRef}`].filter(Boolean) as string[];
  if (keys.length) await prisma.rateLimitCounter.deleteMany({ where: { key: { in: keys } } });
}

/** Estado actual sin incrementar. */
export async function failureState(refs: { sessionRef: string | null; accountRef?: string }): Promise<FailureState> {
  const [session, account, global, flag] = await Promise.all([
    refs.sessionRef ? read(`fail:sess:${refs.sessionRef}`, SESSION_WINDOW_MS) : Promise.resolve(0),
    refs.accountRef ? read(`fail:acct:${refs.accountRef}`, ACCOUNT_WINDOW_MS) : Promise.resolve(0),
    read("fail:global", GLOBAL_WINDOW_MS),
    read("flag:global_captcha", GLOBAL_CAPTCHA_MS),
  ]);
  let lockedForMs = 0;
  if (account >= ACCOUNT_LOCK_AFTER && refs.accountRef) {
    const row = await prisma.rateLimitCounter.findUnique({ where: { key: `fail:acct:${refs.accountRef}` } });
    if (row) lockedForMs = Math.max(0, row.windowStart.getTime() + ACCOUNT_WINDOW_MS - Date.now());
  }
  return { session, account, global, globalCaptchaOn: flag > 0, lockedForMs };
}

/**
 * ¿Se exige CAPTCHA? Sin sesión válida (sin cookie anónima firmada) se exige
 * siempre: descartar la cookie no da intentos gratis.
 */
export function captchaRequired(sessionRef: string | null, state: FailureState): boolean {
  if (!sessionRef) return true;
  return state.session >= CAPTCHA_AFTER || state.account >= CAPTCHA_AFTER || state.globalCaptchaOn || state.global >= GLOBAL_CAPTCHA_THRESHOLD;
}
