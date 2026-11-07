import { afterEach, describe, expect, it, vi } from "vitest";
import { blindIndex, decryptField, encryptField } from "./crypto";

describe("encryptField / decryptField (AES-256-GCM)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("ida y vuelta, con IV distinto en cada cifrado", () => {
    const a = encryptField("BBCL12", "vehicle:1:plate");
    const b = encryptField("BBCL12", "vehicle:1:plate");
    expect(a).not.toBe(b);
    expect(a.startsWith("v1:k1:")).toBe(true);
    expect(decryptField(a, "vehicle:1:plate")).toBe("BBCL12");
  });

  it("la AAD liga el valor a su fila: copiarlo a otra fila hace fallar el descifrado", () => {
    const stored = encryptField("BBCL12", "vehicle:1:plate");
    expect(() => decryptField(stored, "vehicle:2:plate")).toThrow();
  });

  it("detecta la manipulación del texto cifrado (tag GCM)", () => {
    const [v, k, iv, ct, tag] = encryptField("BBCL12", "x").split(":");
    const flipped = Buffer.from(ct, "base64url");
    flipped[0] ^= 1;
    expect(() => decryptField([v, k, iv, flipped.toString("base64url"), tag].join(":"), "x")).toThrow();
  });

  it("rotación: descifra con la clave anterior mientras se re-cifra", async () => {
    const old = "11".repeat(32);
    vi.stubEnv("DATA_ENCRYPTION_KEY", old);
    vi.stubEnv("DATA_ENCRYPTION_KEY_ID", "k1");
    const c1 = await import("./crypto");
    const stored = c1.encryptField("RUT", "user:1:rut");
    vi.resetModules();
    vi.stubEnv("DATA_ENCRYPTION_KEY", "22".repeat(32));
    vi.stubEnv("DATA_ENCRYPTION_KEY_ID", "k2");
    vi.stubEnv("DATA_ENCRYPTION_KEY_K1", old);
    const c2 = await import("./crypto");
    expect(c2.decryptField(stored, "user:1:rut")).toBe("RUT");
    expect(c2.encryptField("RUT", "user:1:rut").startsWith("v1:k2:")).toBe(true);
  });
});

describe("blindIndex", () => {
  it("es determinista y depende del ámbito (organización) de la patente", () => {
    expect(blindIndex("plate", "BBCL12", "org-a")).toBe(blindIndex("plate", "BBCL12", "org-a"));
    expect(blindIndex("plate", "BBCL12", "org-a")).not.toBe(blindIndex("plate", "BBCL12", "org-b"));
    expect(blindIndex("plate", "BBCL12")).not.toBe(blindIndex("rut", "BBCL12"));
  });
});

describe("AES-GCM con etiqueta completa (Fase 12, Semgrep gcm-no-tag-length)", () => {
  it("rechaza una etiqueta truncada", async () => {
    const { encryptField, decryptField } = await import("./crypto");
    const stored = encryptField("BBCL12", "vehicle:x:plate");
    const parts = stored.split(":");
    const truncated = Buffer.from(parts[4], "base64url").subarray(0, 4).toString("base64url");
    expect(() => decryptField([...parts.slice(0, 4), truncated].join(":"), "vehicle:x:plate")).toThrow();
    expect(decryptField(stored, "vehicle:x:plate")).toBe("BBCL12");
  });
});
