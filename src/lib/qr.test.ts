import { describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { key } from "./keys";
import { QR_TTL_MS, signQrToken, verifyQrToken } from "./qr";
import { signToken } from "./jwt";

const ORG = "3f2b8c1e-9d4a-4b7e-8c21-0a6f5e9d1b34";
const VEH = "8c7d6e5f-4a3b-4c2d-9e1f-0a9b8c7d6e5f";
const GUARD = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

describe("QR efímero de un solo uso (RT-01 / RQ-05)", () => {
  it("firma y verifica: vehículo, organización, emisor y jti únicos", async () => {
    const a = await signQrToken({ vehicleId: VEH, organizationId: ORG, issuedBy: GUARD });
    const b = await signQrToken({ vehicleId: VEH, organizationId: ORG, issuedBy: GUARD });
    expect(a.jti).not.toBe(b.jti);
    const v = await verifyQrToken(a.token, ORG);
    expect(v).toMatchObject({ ok: true, vehicleId: VEH, organizationId: ORG, issuedBy: GUARD, jti: a.jti });
    expect(a.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(QR_TTL_MS);
  });

  it("rechaza un token vencido", async () => {
    const { token } = await signQrToken({ vehicleId: VEH, organizationId: ORG, issuedBy: GUARD }, Date.now() - QR_TTL_MS - 10_000);
    expect(await verifyQrToken(token, ORG)).toEqual({ ok: false, error: "expirado" });
  });

  it("rechaza un QR de otra organización", async () => {
    const { token } = await signQrToken({ vehicleId: VEH, organizationId: ORG, issuedBy: GUARD });
    expect(await verifyQrToken(token, "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d")).toEqual({ ok: false, error: "otra_org" });
  });

  it("rechaza una firma alterada", async () => {
    const { token } = await signQrToken({ vehicleId: VEH, organizationId: ORG, issuedBy: GUARD });
    const [h, p] = token.split(".");
    const forged = [h, b64({ ...JSON.parse(Buffer.from(p, "base64url").toString()), sub: "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e" }), token.split(".")[2]].join(".");
    expect(await verifyQrToken(forged, ORG)).toEqual({ ok: false, error: "invalido" });
  });

  it("rechaza alg: none", async () => {
    const now = Math.floor(Date.now() / 1000);
    const unsigned = `${b64({ alg: "none", typ: "sigte-qr+jwt" })}.${b64({ sub: VEH, org: ORG, jti: GUARD, iat: now, exp: now + 300, iss: "sigte.local", aud: "sigte.qr" })}.`;
    expect(await verifyQrToken(unsigned, ORG)).toEqual({ ok: false, error: "invalido" });
  });

  it("rechaza una audiencia distinta aunque esté firmado con la misma clave", async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({ org: ORG })
      .setProtectedHeader({ alg: "HS256", typ: "sigte-qr+jwt" })
      .setSubject(VEH)
      .setJti(GUARD)
      .setIssuedAt(now)
      .setExpirationTime(now + 300)
      .setIssuer("sigte.local")
      .setAudience("otra.app")
      .sign(key("QR_SECRET"));
    expect(await verifyQrToken(token, ORG)).toEqual({ ok: false, error: "invalido" });
  });

  it("un token de sesión no sirve como QR (typ, aud y clave distintos)", async () => {
    const session = await signToken({ sub: VEH, email: "x@test.cl", role: "USER", name: "x", organizationId: ORG });
    expect(await verifyQrToken(session, ORG)).toEqual({ ok: false, error: "invalido" });
  });

  it("rechaza tokens desmesurados sin intentar verificarlos", async () => {
    expect(await verifyQrToken("a".repeat(2000), ORG)).toEqual({ ok: false, error: "invalido" });
  });
});
