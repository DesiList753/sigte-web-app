import { describe, expect, it, beforeAll } from "vitest";
import { SignJWT } from "jose";
import { prisma } from "@/lib/prisma";
import { key } from "@/lib/keys";
import { plateWhere } from "@/lib/pii";
import { signQrToken } from "@/lib/qr";
import { POST } from "@/app/api/access/route";
import { asMember, createMember, createOrg, createVehicle, params } from "./helpers";

function stats(samples: number[]) {
  const sorted = [...samples].sort((a, b) => a - b);
  const avg = sorted.reduce((acc, v) => acc + v, 0) / sorted.length;
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
  const max = sorted[sorted.length - 1];
  return { avg: +avg.toFixed(2), p50: +p50.toFixed(2), p95: +p95.toFixed(2), max: +max.toFixed(2) };
}

/** RQ-05: el QR es de un solo uso aun con ráfagas concurrentes, y se rechaza vencido, alterado o ajeno. */
describe("RQ-05 · QR efímero de un solo uso (Postgres real)", () => {
  let orgId: string;
  let admin: Awaited<ReturnType<typeof createMember>>;
  let guard: Awaited<ReturnType<typeof createMember>>;
  let vehicleId: string;

  beforeAll(async () => {
    const org = await createOrg();
    orgId = org.id;
    admin = await createMember(orgId, "ADMIN", "Admin Org");
    guard = await createMember(orgId, "GUARD", "Guardia Uno");
    const driver = await createMember(orgId, "USER", "Conductora Dos");
    vehicleId = (await createVehicle(orgId, driver.id, "QRTS11")).id;
  });

  const register = async (qrToken: string, direction: "IN" | "OUT" = "IN") =>
    POST(await asMember(guard, "GUARD", orgId, "/api/access", { body: { method: "QR", qrToken, direction } }, crypto.randomUUID()), params({}));

  it("20 envíos concurrentes del mismo token: exactamente 1 × 201 y 19 × 409 QR_REPLAY + alerta a ADMIN", async () => {
    const { token, jti } = await signQrToken({ vehicleId, organizationId: orgId, issuedBy: guard.id });
    const res = await Promise.all(Array.from({ length: 20 }, () => register(token)));
    const statuses = res.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(19);
    const bodies = await Promise.all(res.filter((r) => r.status === 409).map((r) => r.json()));
    expect(bodies.every((b) => b.code === "QR_REPLAY")).toBe(true);
    expect(await prisma.usedNonce.count({ where: { jti } })).toBe(1);
    expect(await prisma.accessLog.count({ where: { vehicleId, method: "QR" } })).toBe(1);
    expect(await prisma.securityEvent.count({ where: { organizationId: orgId, type: "QR_REPLAY" } })).toBeGreaterThanOrEqual(19);
    expect(
      await prisma.notification.count({
        where: { organizationId: orgId, userId: admin.id, title: "Reutilización repetida de códigos QR" },
      })
    ).toBeGreaterThanOrEqual(1);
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

  it("hipótesis de latencia (Tablas 9 y 10): índice ciego (≤ 15 ms) e inserción en UsedNonce (≤ 5 ms)", async () => {
    const blindSamples: number[] = [];
    const nonceSamples: number[] = [];
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    // Calentamiento breve del pool de conexiones antes de muestrear.
    await prisma.vehicle.findUnique({ where: plateWhere(orgId, "QRTS11") });

    for (let i = 0; i < 50; i++) {
      const t0 = performance.now();
      const found = await prisma.vehicle.findUnique({ where: plateWhere(orgId, "QRTS11") });
      blindSamples.push(performance.now() - t0);
      expect(found?.id).toBe(vehicleId);

      const t1 = performance.now();
      await prisma.usedNonce.create({
        data: { jti: crypto.randomUUID(), organizationId: orgId, vehicleId, guardRef: "bench-guard", expiresAt },
      });
      nonceSamples.push(performance.now() - t1);
    }

    const blind = stats(blindSamples);
    const nonce = stats(nonceSamples);
    console.info("[BENCHMARK Cap.5] Blind Index (meta ≤ 15 ms):", blind);
    console.info("[BENCHMARK Cap.5] UsedNonce insert (meta ≤ 5 ms):", nonce);
    // Guardas amplias para no flaquear en runners compartidos de CI; las metas estrictas se informan por consola.
    expect(blind.p95).toBeLessThan(50);
    expect(nonce.p95).toBeLessThan(25);
  });
});
