import { NextResponse, type NextRequest } from "next/server";
import {
  accountRefFor,
  captchaRequired,
  consume,
  failureState,
  recordFailure,
  resetFailures,
} from "./rate-limit";
import { securityEventFrom } from "./security-events";
import { sessionRefFrom } from "./session-id";
import { verifyTurnstile, type TurnstileAction } from "./turnstile";
import { getSessionFromRequest } from "./auth";

/**
 * Compuerta de los endpoints públicos interactivos (Fase 8): login, registro,
 * alta de organización, recuperación y restablecimiento de contraseña. Los
 * endpoints del guardia nunca piden CAPTCHA (RNF-01: ≤ 2 s en barrera).
 */
export type GateRefs = { sessionRef: string | null; accountRef?: string; route: string };

export type GateResult = { ok: true; refs: GateRefs } | { ok: false; response: NextResponse };

function captchaResponse(message = "Completa la verificación para continuar") {
  return NextResponse.json(
    { error: message, code: "CAPTCHA_REQUIRED", captchaRequired: true },
    { status: 403, headers: { "X-Captcha-Required": "true" } }
  );
}

export async function authGate(
  req: NextRequest,
  opts: { action: TurnstileAction; account?: string; turnstileToken?: string }
): Promise<GateResult> {
  const session = await getSessionFromRequest(req);
  const sessionRef = sessionRefFrom(req, session);
  const accountRef = opts.account ? accountRefFor(opts.account) : undefined;
  const refs: GateRefs = { sessionRef, accountRef, route: req.nextUrl.pathname };

  if (sessionRef) {
    const quota = await consume("AUTH", sessionRef);
    if (!quota.allowed) {
      await securityEventFrom(req, { type: "RATE_LIMITED", sessionRef, detail: { tier: "AUTH" } });
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Demasiadas solicitudes. Espera un momento e intenta de nuevo.", code: "RATE_LIMITED" },
          { status: 429, headers: { "Retry-After": String(quota.retryAfter) } }
        ),
      };
    }
  }

  const state = await failureState({ sessionRef, accountRef });
  if (state.lockedForMs > 0) {
    const minutes = Math.max(1, Math.ceil(state.lockedForMs / 60_000));
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Demasiados intentos fallidos. Intenta de nuevo en ${minutes} minuto(s).`, code: "ACCOUNT_LOCKED" },
        { status: 429, headers: { "Retry-After": String(Math.ceil(state.lockedForMs / 1000)) } }
      ),
    };
  }

  if (captchaRequired(sessionRef, state)) {
    if (!opts.turnstileToken) {
      await securityEventFrom(req, { type: "CAPTCHA_REQUIRED", sessionRef, detail: { action: opts.action } });
      return { ok: false, response: captchaResponse() };
    }
    const verified = await verifyTurnstile(opts.turnstileToken, opts.action);
    if (!verified.ok) {
      if (verified.reason === "unavailable") {
        return {
          ok: false,
          response: NextResponse.json({ error: "La verificación no está disponible. Intenta en unos minutos.", code: "CAPTCHA_UNAVAILABLE" }, { status: 503 }),
        };
      }
      await securityEventFrom(req, { type: "CAPTCHA_FAILED", sessionRef, detail: { action: opts.action } });
      return { ok: false, response: captchaResponse("La verificación no fue válida. Inténtalo de nuevo.") };
    }
    await securityEventFrom(req, { type: "CAPTCHA_PASSED", sessionRef, detail: { action: opts.action } });
  }
  return { ok: true, refs };
}

/**
 * Fallo de autenticación: suma en las tres capas, registra el evento y dice si
 * el próximo intento exigirá CAPTCHA (el formulario lo muestra de inmediato).
 */
export async function authFailure(req: NextRequest, refs: GateRefs, detail: Record<string, string> = {}) {
  const state = await recordFailure(refs);
  await securityEventFrom(req, { type: "AUTH_FAILURE", sessionRef: refs.sessionRef, detail });
  if (state.globalTripped) await securityEventFrom(req, { type: "GLOBAL_CAPTCHA_ON", detail: { failures: String(state.global) } });
  if (state.lockedForMs > 0) await securityEventFrom(req, { type: "AUTH_LOCKED", sessionRef: refs.sessionRef, detail });
  return { captchaRequired: captchaRequired(refs.sessionRef, state), lockedForMs: state.lockedForMs };
}

export function authSuccess(refs: GateRefs) {
  return resetFailures(refs);
}
