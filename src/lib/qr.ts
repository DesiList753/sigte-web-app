import { randomUUID } from "crypto";
import { SignJWT, errors, jwtVerify } from "jose";
import { key } from "./keys";
import { isUuid } from "./ids";

/**
 * QR de acceso efímero y de un solo uso (RT-01 / RQ-05, Fase 6).
 *
 * JWT HS256 firmado con QR_SECRET:
 *   header { alg: "HS256", typ: "sigte-qr+jwt" }
 *   claims { sub: vehicleId, org, uid (quién lo emitió), jti, iat, exp = iat + 300, iss, aud: "sigte.qr" }
 *
 * - La verificación restringe el algoritmo a HS256 (rechaza alg: none) y valida
 *   typ, iss y aud, así un token de sesión no sirve como QR ni al revés.
 * - `jti` se consume en UsedNonce en la MISMA transacción que registra el
 *   acceso; la consulta previa del guardia solo verifica, sin consumir.
 */
export const QR_TTL_MS = 5 * 60_000;
const TYP = "sigte-qr+jwt";
const AUDIENCE = "sigte.qr";
const ISSUER = process.env.JWT_ISSUER ?? "sigte.local";

export type QrClaims = { vehicleId: string; organizationId: string; issuedBy: string; jti: string; expiresAt: Date };

export async function signQrToken(v: { vehicleId: string; organizationId: string; issuedBy: string }, now = Date.now()) {
  const jti = randomUUID();
  const iat = Math.floor(now / 1000);
  const exp = iat + QR_TTL_MS / 1000;
  const token = await new SignJWT({ org: v.organizationId, uid: v.issuedBy })
    .setProtectedHeader({ alg: "HS256", typ: TYP })
    .setSubject(v.vehicleId)
    .setJti(jti)
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .sign(key("QR_SECRET"));
  return { token, jti, expiresAt: new Date(exp * 1000) };
}

export type QrVerifyResult =
  | ({ ok: true } & QrClaims)
  | { ok: false; error: "invalido" | "expirado" | "otra_org" };

export async function verifyQrToken(token: string, organizationId: string): Promise<QrVerifyResult> {
  if (token.length > 1024) return { ok: false, error: "invalido" };
  try {
    const { payload, protectedHeader } = await jwtVerify(token, key("QR_SECRET"), {
      algorithms: ["HS256"],
      audience: AUDIENCE,
      issuer: ISSUER,
      typ: TYP,
      clockTolerance: 5,
      requiredClaims: ["sub", "jti", "exp", "iat"],
    });
    if (protectedHeader.typ !== TYP) return { ok: false, error: "invalido" };
    if (!isUuid(payload.sub) || !isUuid(payload.jti)) return { ok: false, error: "invalido" };
    if (payload.org !== organizationId) return { ok: false, error: "otra_org" };
    return {
      ok: true,
      vehicleId: payload.sub!,
      organizationId: payload.org as string,
      issuedBy: (payload.uid as string) ?? "",
      jti: payload.jti!,
      expiresAt: new Date(payload.exp! * 1000),
    };
  } catch (err) {
    if (err instanceof errors.JWTExpired) return { ok: false, error: "expirado" };
    return { ok: false, error: "invalido" };
  }
}
