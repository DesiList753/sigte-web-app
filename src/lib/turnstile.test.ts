import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function load(secret = "real-secret-key") {
  vi.stubEnv("TURNSTILE_SECRET_KEY", secret);
  vi.stubEnv("APP_URL", "https://sigte.example.cl");
  return import("./turnstile");
}

const reply = (body: object, ok = true) => vi.fn().mockResolvedValue({ ok, json: async () => body });

describe("verifyTurnstile", () => {
  it("no envía la IP del usuario (D2) y valida action, hostname y antigüedad", async () => {
    const fetchMock = reply({ success: true, action: "login", hostname: "sigte.example.cl", challenge_ts: new Date().toISOString() });
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstile } = await load();
    expect(await verifyTurnstile("tok", "login")).toEqual({ ok: true });
    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.has("remoteip")).toBe(false);
    expect(body.get("idempotency_key")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("rechaza otra acción, otro host o un desafío viejo", async () => {
    const { verifyTurnstile } = await load();
    vi.stubGlobal("fetch", reply({ success: true, action: "signup", hostname: "sigte.example.cl", challenge_ts: new Date().toISOString() }));
    expect(await verifyTurnstile("t", "login")).toEqual({ ok: false, reason: "invalid" });
    vi.stubGlobal("fetch", reply({ success: true, action: "login", hostname: "evil.cl", challenge_ts: new Date().toISOString() }));
    expect(await verifyTurnstile("t", "login")).toEqual({ ok: false, reason: "invalid" });
    vi.stubGlobal("fetch", reply({ success: true, action: "login", hostname: "sigte.example.cl", challenge_ts: new Date(Date.now() - 600_000).toISOString() }));
    expect(await verifyTurnstile("t", "login")).toEqual({ ok: false, reason: "invalid" });
  });

  it("falla cerrado si Cloudflare no responde", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    const { verifyTurnstile } = await load();
    expect(await verifyTurnstile("t", "login")).toEqual({ ok: false, reason: "unavailable" });
  });

  it("sin token no consulta a Cloudflare", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const { verifyTurnstile } = await load();
    expect(await verifyTurnstile(undefined, "login")).toEqual({ ok: false, reason: "missing" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
