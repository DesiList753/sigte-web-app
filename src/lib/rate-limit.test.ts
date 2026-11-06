import { describe, expect, it } from "vitest";
import { CAPTCHA_AFTER, GLOBAL_CAPTCHA_THRESHOLD, captchaRequired, type FailureState } from "./rate-limit";
import { newAnonCookieValue, sessionRefFrom, verifyAnonCookie } from "./session-id";

const clean: FailureState = { session: 0, account: 0, global: 0, globalCaptchaOn: false, lockedForMs: 0 };

describe("captchaRequired (RT-07)", () => {
  it("sin sesión emitida por el servidor se exige siempre", () => {
    expect(captchaRequired(null, clean)).toBe(true);
  });
  it("2 fallos en la sesión A exigen CAPTCHA en A; la sesión B no se ve afectada", () => {
    expect(captchaRequired("A", { ...clean, session: CAPTCHA_AFTER })).toBe(true);
    expect(captchaRequired("B", clean)).toBe(false);
  });
  it("2 fallos sobre una cuenta lo exigen desde cualquier sesión", () => {
    expect(captchaRequired("nueva", { ...clean, account: CAPTCHA_AFTER })).toBe(true);
  });
  it("el umbral global lo activa para todos", () => {
    expect(captchaRequired("X", { ...clean, global: GLOBAL_CAPTCHA_THRESHOLD })).toBe(true);
    expect(captchaRequired("X", { ...clean, globalCaptchaOn: true })).toBe(true);
  });
});

describe("cookie de sesión anónima", () => {
  it("solo acepta valores firmados por el servidor", () => {
    const v = newAnonCookieValue();
    expect(verifyAnonCookie(v)).toMatch(/^[0-9a-f-]{36}$/);
    const [id] = v.split(".");
    expect(verifyAnonCookie(`${id}.firmafalsa`)).toBeNull();
    expect(verifyAnonCookie("x-session-id-del-cliente")).toBeNull();
  });
  it("la referencia nunca es el valor de la cookie ni un identificador del cliente", () => {
    const v = newAnonCookieValue();
    const ref = sessionRefFrom({ cookies: { get: () => ({ value: v }) } } as never, null);
    expect(ref).toMatch(/^[0-9a-f]{64}$/);
    expect(ref).not.toContain(v.split(".")[0]);
    expect(sessionRefFrom({ cookies: { get: () => undefined } } as never, null)).toBeNull();
  });
});
