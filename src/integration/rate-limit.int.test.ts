import { describe, expect, it, beforeAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { newAnonCookieValue } from "@/lib/session-id";
import { GLOBAL_CAPTCHA_THRESHOLD } from "@/lib/rate-limit";
import { POST as LOGIN } from "@/app/api/auth/login/route";
import { anonymous, createMember, createOrg } from "./helpers";

/**
 * RT-07 (D2): limitación por capas SIN IP. Todas las peticiones salen de la
 * misma "IP" (no hay cabecera de IP): las reglas dependen solo de la sesión
 * firmada por el servidor, de la cuenta y del umbral global.
 */
describe("RT-07 · limitación de tasa por capas y Turnstile (Postgres real)", () => {
  let emails: string[];

  beforeAll(async () => {
    await prisma.rateLimitCounter.deleteMany({});
    const org = await createOrg();
    emails = [];
    for (let i = 0; i < 4; i++) emails.push((await createMember(org.id, "USER")).email);
  });

  const attempt = (email: string, cookie: string | null, password = "incorrecta") =>
    LOGIN(anonymous("/api/auth/login", { body: { email, password } }, cookie));

  it("2 fallos en la sesión A exigen el desafío en A, sin afectar a la sesión B", async () => {
    const A = newAnonCookieValue();
    expect((await attempt(emails[0], A)).status).toBe(401);
    const second = await attempt(emails[1], A);
    expect(second.status).toBe(401);
    expect((await second.json()).captchaRequired).toBe(true);
    const third = await attempt(emails[2], A);
    expect(third.status).toBe(403);
    expect(await third.json()).toMatchObject({ code: "CAPTCHA_REQUIRED", captchaRequired: true });
    expect(third.headers.get("x-captcha-required")).toBe("true");

    // La sesión B, misma "IP", otra cuenta: sigue sin desafío.
    expect((await attempt(emails[3], newAnonCookieValue())).status).toBe(401);
  });

  it("2 fallos sobre una cuenta desde sesiones distintas exigen el desafío para esa cuenta", async () => {
    await prisma.rateLimitCounter.deleteMany({});
    await attempt(emails[3], newAnonCookieValue());
    await attempt(emails[3], newAnonCookieValue());
    const fresh = await attempt(emails[3], newAnonCookieValue());
    expect(fresh.status).toBe(403);
    // Sin bloqueo de cuenta: la respuesta es el desafío, nunca 429 ACCOUNT_LOCKED.
    expect((await fresh.json()).code).toBe("CAPTCHA_REQUIRED");
  });

  it("sin cookie de sesión válida se exige el desafío siempre", async () => {
    await prisma.rateLimitCounter.deleteMany({});
    expect((await attempt(emails[0], null)).status).toBe(403);
    expect((await attempt(emails[0], "falsificada.firma")).status).toBe(403);
  });

  it("superar el umbral global activa el desafío para todos", async () => {
    await prisma.rateLimitCounter.deleteMany({});
    for (let i = 0; i < GLOBAL_CAPTCHA_THRESHOLD; i++) await attempt(`nadie-${i}@integracion.test`, newAnonCookieValue());
    const anyone = await attempt(emails[1], newAnonCookieValue());
    expect(anyone.status).toBe(403);
    expect(await prisma.securityEvent.count({ where: { type: "GLOBAL_CAPTCHA_ON" } })).toBeGreaterThanOrEqual(1);
    await prisma.rateLimitCounter.deleteMany({});
  });

  it("RQ-07: los eventos registrados no contienen correos en claro ni la IP", async () => {
    const events = await prisma.securityEvent.findMany({ where: { type: { in: ["AUTH_FAILURE", "CAPTCHA_REQUIRED", "GLOBAL_CAPTCHA_ON"] } } });
    expect(events.length).toBeGreaterThan(0);
    for (const e of events) {
      const text = JSON.stringify(e);
      expect(text).not.toMatch(/@integracion\.test/);
      expect(e.sessionRef === null || /^[0-9a-f]{64}$/.test(e.sessionRef)).toBe(true);
    }
  });
});
