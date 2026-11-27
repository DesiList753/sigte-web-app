import { describe, expect, it, beforeAll } from "vitest";
import { prisma } from "@/lib/prisma";
import { verifyRows } from "@/lib/audit-chain";
import { LPR_OFFLINE_AFTER_MS } from "@/lib/lpr";
import { POST as CREATE } from "@/app/api/lpr-devices/route";
import { PATCH } from "@/app/api/lpr-devices/[id]/route";
import { GET as STATUS } from "@/app/api/lpr-devices/status/route";
import { POST as CAPTURE } from "@/app/api/access/lpr/route";
import { POST as HEARTBEAT } from "@/app/api/access/lpr/heartbeat/route";
import { anonymous, asMember, createMember, createOrg, createVehicle, owner, params } from "./helpers";

/** RQ-08 / D4: cámara LPR con clave de dispositivo, idempotencia y conmutación por heartbeat. */
describe("RQ-08 · integración LPR (Postgres real)", () => {
  let orgId: string;
  let admin: Awaited<ReturnType<typeof createMember>>;
  let guard: Awaited<ReturnType<typeof createMember>>;
  let deviceId: string;
  let apiKey: string;

  const lpr = (path: string, body: unknown, key = apiKey) => anonymous(path, { body, headers: { "x-lpr-api-key": key } }, null);
  const capture = (captureId: string, direction: "IN" | "OUT" = "IN") =>
    CAPTURE(lpr("/api/access/lpr", { captureId, plate: "lp-rx-44", direction, confidence: 0.93, capturedAt: new Date().toISOString() }));

  beforeAll(async () => {
    const org = await createOrg();
    orgId = org.id;
    admin = await createMember(orgId, "ADMIN");
    guard = await createMember(orgId, "GUARD");
    const driver = await createMember(orgId, "USER");
    await createVehicle(orgId, driver.id, "LPRX44");
    const res = await CREATE(await asMember(admin, "ADMIN", orgId, "/api/lpr-devices", { body: { name: "Cámara norte", gateLabel: "Norte" } }), params({}));
    expect(res.status).toBe(201);
    const body = await res.json();
    deviceId = body.device.id;
    apiKey = body.apiKey;
    const stored = await prisma.lprDevice.findUniqueOrThrow({ where: { id: deviceId } });
    expect(JSON.stringify(stored)).not.toContain(apiKey);
  });

  it("registra el ingreso sin guardia y lo sella (digest v2 verificable)", async () => {
    const res = await capture("cap-001");
    expect(res.status).toBe(201);
    const { accessLogId, patente } = await res.json();
    expect(patente).toBe("LPRX44");
    const log = await prisma.accessLog.findUniqueOrThrow({ where: { id: accessLogId } });
    expect(log).toMatchObject({ guardId: null, lprDeviceId: deviceId, lprCaptureId: "cap-001", method: "PLATE" });
    const rows = await verifyRows(prisma);
    expect(rows.mismatches.map((m) => m.id)).not.toContain(accessLogId);
  });

  it("la misma captura enviada 5 veces a la vez deja un solo acceso", async () => {
    const res = await Promise.all(Array.from({ length: 5 }, () => capture("cap-002", "OUT")));
    expect(res.every((r) => r.status === 200 || r.status === 201)).toBe(true);
    const ids = new Set(await Promise.all(res.map(async (r) => (await r.json()).accessLogId)));
    expect(ids.size).toBe(1);
    expect(await prisma.accessLog.count({ where: { lprDeviceId: deviceId, lprCaptureId: "cap-002" } })).toBe(1);
  });

  it("heartbeat → en línea; sin señal sobre LPR_OFFLINE_AFTER_MS (3,5 s) → fuera de línea con un solo LPR_OFFLINE", async () => {
    expect((await HEARTBEAT(lpr("/api/access/lpr/heartbeat", { latencyMs: 12 }))).status).toBe(200);
    const statusReq = () => asMember(guard, "GUARD", orgId, "/api/lpr-devices/status");
    expect((await (await STATUS(await statusReq(), params({}))).json()).devices[0].online).toBe(true);

    // Simula pérdida de heartbeat superando LPR_OFFLINE_AFTER_MS (el estado vive en la BD, no en memoria).
    await owner.lprDevice.update({ where: { id: deviceId }, data: { lastSeenAt: new Date(Date.now() - LPR_OFFLINE_AFTER_MS - 500) } });
    const [a, b] = await Promise.all([STATUS(await statusReq(), params({})), STATUS(await statusReq(), params({}))]);
    expect((await a.json()).devices[0].online).toBe(false);
    expect((await b.json()).offline).toBe(1);
    expect(await prisma.securityEvent.count({ where: { type: "LPR_OFFLINE", organizationId: orgId } })).toBe(1);
  });

  it("una clave revocada responde 401 y registra LPR_KEY_INVALID", async () => {
    const res = await PATCH(await asMember(admin, "ADMIN", orgId, `/api/lpr-devices/${deviceId}`, { method: "PATCH", body: { action: "revoke" } }), params({ id: deviceId }));
    expect(res.status).toBe(200);
    expect((await capture("cap-003")).status).toBe(401);
    expect(await prisma.securityEvent.count({ where: { type: "LPR_KEY_INVALID", organizationId: orgId } })).toBeGreaterThanOrEqual(1);
  });
});
