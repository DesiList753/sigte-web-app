import { describe, expect, it } from "vitest";
import { generateLprKey, hashLprKey, isLprOnline, lprKeyMatches, lprKeyPrefix, LPR_OFFLINE_AFTER_MS } from "./lpr";

describe("claves de dispositivo LPR (Fase 9)", () => {
  it("genera sigte_lpr_<prefijo 8>_<secreto 43> con 256 bits de secreto", () => {
    const { apiKey, keyPrefix, keyHash } = generateLprKey();
    expect(apiKey).toMatch(/^sigte_lpr_[A-Za-z0-9_-]{8}_[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(apiKey.slice(-43), "base64url")).toHaveLength(32);
    expect(lprKeyPrefix(apiKey)).toBe(keyPrefix);
    expect(keyHash).toBe(hashLprKey(apiKey));
    expect(keyHash).not.toContain(apiKey.slice(-43));
  });

  it("dos claves nunca coinciden", () => {
    expect(generateLprKey().apiKey).not.toBe(generateLprKey().apiKey);
  });

  it("rechaza formatos ajenos", () => {
    expect(lprKeyPrefix(null)).toBeNull();
    expect(lprKeyPrefix("Bearer abc")).toBeNull();
    expect(lprKeyPrefix("sigte_lpr_corto_x")).toBeNull();
  });

  it("compara el hash completo", () => {
    const { apiKey, keyHash } = generateLprKey();
    expect(lprKeyMatches(apiKey, keyHash)).toBe(true);
    expect(lprKeyMatches(apiKey.slice(0, -1) + (apiKey.endsWith("A") ? "B" : "A"), keyHash)).toBe(false);
  });

  it("fuera de línea si el último heartbeat supera el umbral LPR_OFFLINE_AFTER_MS (3,5 s)", () => {
    const now = Date.now();
    expect(isLprOnline(null, now)).toBe(false);
    expect(isLprOnline(new Date(now - LPR_OFFLINE_AFTER_MS), now)).toBe(true);
    expect(isLprOnline(new Date(now - LPR_OFFLINE_AFTER_MS - 1), now)).toBe(false);
  });
});
