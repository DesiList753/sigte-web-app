import { describe, expect, it, vi, afterEach } from "vitest";
import { requireKey, requireSecret } from "./env";

describe("requireSecret", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("devuelve el valor si la variable está seteada", () => {
    vi.stubEnv("MY_SECRET", "valor-real");
    expect(requireSecret("MY_SECRET", "fallback")).toBe("valor-real");
  });

  it("en desarrollo, devuelve el fallback si falta", () => {
    vi.stubEnv("MY_SECRET", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(requireSecret("MY_SECRET", "fallback")).toBe("fallback");
  });

  it("en producción, revienta si falta (no usa el fallback)", () => {
    vi.stubEnv("MY_SECRET", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => requireSecret("MY_SECRET", "fallback")).toThrow(/MY_SECRET/);
  });

  it("en producción, funciona normal si la variable está seteada", () => {
    vi.stubEnv("MY_SECRET", "valor-real");
    vi.stubEnv("NODE_ENV", "production");
    expect(requireSecret("MY_SECRET", "fallback")).toBe("valor-real");
  });
});

describe("requireKey (Fase 1)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("trata una cadena vacía como ausente: en producción revienta (defecto 1, QR_SECRET=\"\")", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("QR_SECRET", "   ");
    expect(() => requireKey("QR_SECRET")).toThrow(/QR_SECRET/);
  });

  it("decodifica hex y base64 y exige 32 bytes", () => {
    vi.stubEnv("K_HEX", "ab".repeat(32));
    expect(requireKey("K_HEX").length).toBe(32);
    vi.stubEnv("K_B64", Buffer.alloc(32, 7).toString("base64"));
    expect(requireKey("K_B64").equals(Buffer.alloc(32, 7))).toBe(true);
    vi.stubEnv("K_SHORT", "ab".repeat(16));
    expect(() => requireKey("K_SHORT")).toThrow(/32 bytes/);
  });

  it("en desarrollo deriva una clave determinista distinta por nombre", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("K_A", "");
    vi.stubEnv("K_B", "");
    expect(requireKey("K_A").equals(requireKey("K_A"))).toBe(true);
    expect(requireKey("K_A").equals(requireKey("K_B"))).toBe(false);
  });
});

describe("assertKeys (Fase 1)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("rechaza dos claves con el mismo valor", async () => {
    const same = "cd".repeat(32);
    vi.stubEnv("AUDIT_HMAC_KEY", same);
    vi.stubEnv("BLIND_INDEX_KEY", same);
    const { assertKeys } = await import("./keys");
    expect(() => assertKeys()).toThrow(/no pueden tener el mismo valor/);
  });

  it("acepta claves distintas", async () => {
    const { assertKeys } = await import("./keys");
    expect(() => assertKeys()).not.toThrow();
  });

  it("rechaza un JWT_SECRET de menos de 32 bytes y acepta uno de ≥ 32 bytes", async () => {
    vi.stubEnv("JWT_SECRET", "demasiado-corto");
    const { assertKeys } = await import("./keys");
    expect(() => assertKeys()).toThrow(/32 bytes/);
    vi.stubEnv("JWT_SECRET", "x".repeat(32));
    expect(() => assertKeys()).not.toThrow();
  });
});

describe("assertDatabaseTls (Fase 11)", () => {
  it("en producción exige sslmode=require o verify-*", async () => {
    const { assertDatabaseTls } = await import("./env");
    const prod = (url: string) => ({ NODE_ENV: "production", DATABASE_URL: url }) as unknown as NodeJS.ProcessEnv;
    expect(() => assertDatabaseTls(prod("postgresql://u:p@h/db"))).toThrow(/sslmode/);
    expect(() => assertDatabaseTls(prod("postgresql://u:p@h/db?sslmode=prefer"))).toThrow(/sslmode/);
    expect(() => assertDatabaseTls(prod("postgresql://u:p@h/db?sslmode=require&pgbouncer=true"))).not.toThrow();
    expect(() => assertDatabaseTls(prod("postgresql://u:p@h/db?sslmode=verify-full"))).not.toThrow();
    expect(() => assertDatabaseTls({ NODE_ENV: "development", DATABASE_URL: "postgresql://u:p@h/db" } as unknown as NodeJS.ProcessEnv)).not.toThrow();
  });
});
