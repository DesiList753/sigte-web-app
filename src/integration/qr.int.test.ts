import { describe, expect, it, beforeAll } from "vitest";
import { SignJWT } from "jose";
import { prisma } from "@/lib/prisma";
import { key } from "@/lib/keys";
import { signQrToken } from "@/lib/qr";
import { POST } from "@/app/api/access/route";
import { asMember, createMember, createOrg, createVehicle, params } from "./helpers";

/** RQ-05: el QR es de un solo uso aun con ráfagas concurrentes, y se rechaza vencido, alterado o ajeno. */
describe("RQ-05 · QR efímero de un solo uso (Postgres real)", () => {
  let orgId: string;
  let guard: Awaited<ReturnType<typeof createMember>>;
  let vehicleId: string;

  beforeAll(async () => {
    const org = await createOrg();
    orgId = org.id;
    guard = await createMember(orgId, "GUARD", "Guardia Uno");
    const driver = await createMember(orgId, "USER", "Conductora Dos");
    vehicleId = (await createVehicle(orgId, driver.id, "QRTS11")).id;
  });

  const register = async (qrToken: string, direction: "IN" | "OUT" = "IN") =>
    POST(await asMember(guard, "GUARD", orgId, "/api/access", { body: { method: "QR", qrToken, direction } }, crypto.randomUUID()), params({}));

  it("20 envíos concurrentes del mismo token: exactamente 1 × 201 y 19 × 409 QR_REPLAY", async () => {
    const { token, jti } = await signQrToken({ vehicleId, organizationId: orgId, issuedBy: guard.id });
    const res = await Promise.all(Array.from({ length: 20 }, () => register(token)));
    const statuses = res.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(19);
    const bodies = await Promise.all(res.filter((r) => r.status === 409).map((r) => r.json()));
    expect(bodies.every((b) => b.code === "QR_REPLAY")).toBe(true);
    expect(await prisma.usedNonce.count({ where: { jti } })).toBe(1);
    expect(await prisma.accessLog.count({ where: { vehicleId, method: "QR" } })).toBe(1);
  });

  it("token vencido → 422 QR_EXPIRED", async () => {
    const { token } = await signQrToken({ vehicleId, organizationId: orgId, issuedBy: guard.id }, Date.now() - 10 * 60_000);
    const r = await register(token, "OUT");
    expect(r.status).toBe(422);
    expect((await r.json()).code).toBe("QR_EXPIRED");
  });

  it("firma alterada, alg: none y audiencia distinta → 422 QR_INVALID", async () => {
    const { token } = await signQrToken({ vehicleId, organizationId: orgId, issuedBy: guard.id });
    const [h, p, s] = token.split(".");
    const tampered = `${h}.${p}.${s.slice(0, -2)}${s.endsWith("AA") ? "BB" : "AA"}`;
    const none = `${Buffer.from(JSON.stringify({ alg: "none", typ: "sigte-qr+jwt" })).toString("base64url")}.${p}.`;
    const otherAud = await new SignJWT({ org: orgId, uid: guard.id })
      .setProtectedHeader({ alg: "HS256", typ: "sigte-qr+jwt" })
      .setSubject(vehicleId)
      .setJti(crypto.randomUUID())
      .setIssuedAt()
      .setExpirationTime("5m")
      .setIssuer(process.env.JWT_ISSUER ?? "sigte.local")
      .setAudience("sigte.session")
      .sign(key("QR_SECRET"));
    for (const t of [tampered, none, otherAud]) {
      const r = await register(t, "OUT");
      expect(r.status).toBe(422);
      expect((await r.json()).code).toBe("QR_INVALID");
    }
  });
});
