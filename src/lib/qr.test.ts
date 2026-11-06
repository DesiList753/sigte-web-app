import { describe, expect, it } from "vitest";
import { signQrToken, verifyQrToken, QR_TTL_MS } from "./qr";

describe("signQrToken / verifyQrToken", () => {
  it("valida un token recién emitido", () => {
    const issuedAt = Date.now();
    const token = signQrToken("99b5202f-f181-4828-8461-3571f0f67f94", issuedAt);
    const result = verifyQrToken(token);
    expect(result).toEqual({ ok: true, vehicleId: "99b5202f-f181-4828-8461-3571f0f67f94", issuedAt });
  });

  it("rechaza un token expirado", () => {
    const issuedAt = Date.now() - QR_TTL_MS - 1000;
    const token = signQrToken("99b5202f-f181-4828-8461-3571f0f67f94", issuedAt);
    const result = verifyQrToken(token);
    expect(result).toEqual({ ok: false, error: "expirado" });
  });

  it("rechaza un token con firma manipulada", () => {
    const token = signQrToken("99b5202f-f181-4828-8461-3571f0f67f94", Date.now());
    const lastChar = token.slice(-1);
    const flipped = lastChar === "f" ? "0" : "f";
    const tampered = token.slice(0, -1) + flipped;
    const result = verifyQrToken(tampered);
    expect(result).toEqual({ ok: false, error: "invalido" });
  });

  it("rechaza un formato corrupto", () => {
    expect(verifyQrToken("no-es-un-token")).toEqual({ ok: false, error: "invalido" });
  });
});
