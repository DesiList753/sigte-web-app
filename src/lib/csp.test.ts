import { describe, expect, it } from "vitest";
import { buildCsp, cspHeaderName, newNonce } from "./csp";

describe("CSP con nonce (Fase 11)", () => {
  it("producción: nonce + strict-dynamic, sin unsafe-eval ni unsafe-inline en scripts", () => {
    const csp = buildCsp("abc123", false);
    const script = csp.split("; ").find((d) => d.startsWith("script-src"))!;
    expect(script).toContain("'nonce-abc123'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("unsafe");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-src https://challenges.cloudflare.com");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("desarrollo agrega unsafe-eval (React Refresh)", () => {
    expect(buildCsp("n", true)).toContain("'unsafe-eval'");
  });

  it("Report-Only por defecto; bloqueante con CSP_ENFORCE", () => {
    expect(cspHeaderName(false)).toBe("Content-Security-Policy-Report-Only");
    expect(cspHeaderName(true)).toBe("Content-Security-Policy");
  });

  it("un nonce distinto por petición", () => {
    expect(newNonce()).not.toBe(newNonce());
  });
});
