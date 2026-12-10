import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { generateLprKey } from "@/lib/lpr";
import { withCipher } from "@/test/fixtures";
import { ORG_A } from "@/test/tenant";

const KEY = generateLprKey();
const DEVICE_ID = "3b7f1c2a-9d4e-4f5a-8b6c-7d8e9f0a1b2c";

function device(overrides: Record<string, unknown> = {}) {
  return {
    id: DEVICE_ID,
    organizationId: ORG_A,
    name: "Cámara principal",
    gateLabel: "Acceso norte",
    blockId: null,
    keyPrefix: KEY.keyPrefix,
    keyHash: KEY.keyHash,
    active: true,
    online: true,
    lastSeenAt: new Date(),
    lastLatencyMs: null,
    revokedAt: null,
    createdAt: new Date(0),
    organization: { status: "ACTIVE", plan: { features: ["LPR"] } },
    ...overrides,
  };
}

const vehicle = withCipher({
  id: "99b5202f-f181-4828-8461-3571f0f67f94",
  plate: "BBCL12",
  ownerId: "d6d77053-92bc-4af6-8332-8bea8c4c6904",
  authorized: true,
  currentBlockId: null,
  organizationId: ORG_A,
});

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      lprDevice: { findUnique: vi.fn(), update: vi.fn().mockResolvedValue({}), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      vehicle: { findUnique: vi.fn(), update: vi.fn().mockResolvedValue({}), count: vi.fn().mockResolvedValue(0) },
      accessLog: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({
          id: "91fcf87b-fa1d-4d34-8961-89c136ac203b",
          timestamp: new Date(0),
          note: null,
          block: null,
          ...data,
        })),
      },
      parkingBlock: { findFirst: vi.fn() },
      parkingEvent: { findFirst: vi.fn().mockResolvedValue(null) },
      organization: { findUnique: vi.fn().mockResolvedValue({ defaultBlockId: null }) },
      notification: { create: vi.fn().mockResolvedValue({}) },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { POST } from "./route";
import { POST as HEARTBEAT } from "./heartbeat/route";

const capture = { captureId: "cap-1", plate: "BB-CL-12", direction: "IN", confidence: 0.97, capturedAt: new Date().toISOString() };

function req(path: string, body: unknown, key: string | null = KEY.apiKey) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (key) headers["x-lpr-api-key"] = key;
  return new NextRequest(`http://localhost${path}`, { method: "POST", headers, body: JSON.stringify(body) });
}

const securityEvents = () => vi.mocked(prisma.securityEvent.create).mock.calls.map(([a]) => (a as { data: { type: string } }).data.type);

describe("POST /api/access/lpr (Fase 9)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.lprDevice.findUnique).mockResolvedValue(device() as never);
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(vehicle as never);
    vi.mocked(prisma.accessLog.findUnique).mockResolvedValue(null);
  });

  it.each([
    ["sin clave", null, {}],
    ["clave con otro secreto", `sigte_lpr_${KEY.keyPrefix}_${"A".repeat(43)}`, {}],
    ["dispositivo revocado", KEY.apiKey, { revokedAt: new Date() }],
    ["organización suspendida", KEY.apiKey, { organization: { status: "SUSPENDED", plan: { features: ["LPR"] } } }],
    ["plan sin LPR", KEY.apiKey, { organization: { status: "ACTIVE", plan: { features: ["QR"] } } }],
  ])("%s → 401 y LPR_KEY_INVALID", async (_name, key, overrides) => {
    vi.mocked(prisma.lprDevice.findUnique).mockResolvedValue(device(overrides) as never);
    const res = await POST(req("/api/access/lpr", capture, key));
    expect(res.status).toBe(401);
    expect(securityEvents()).toContain("LPR_KEY_INVALID");
    expect(prisma.accessLog.create).not.toHaveBeenCalled();
  });

  it("registra el acceso sin guardia, con el dispositivo y la captura, y lo encadena", async () => {
    const res = await POST(req("/api/access/lpr", capture));
    expect(res.status).toBe(201);
    expect(res.headers.get("server-timing")).toMatch(/^app;dur=/);
    const body = await res.json();
    expect(body).toMatchObject({ veredicto: "ALLOW", autorizado: true, patente: "BBCL12", gateId: "Acceso norte" });
    expect(prisma.accessLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ method: "PLATE", guardId: null, lprDeviceId: DEVICE_ID, lprCaptureId: "cap-1" }),
      })
    );
    expect(prisma.securityAuditLog.createMany).toHaveBeenCalled();
  });

  it("un captureId repetido devuelve el veredicto original sin registrar otro acceso", async () => {
    vi.mocked(prisma.accessLog.findUnique).mockResolvedValue({ id: "91fcf87b-fa1d-4d34-8961-89c136ac203b", vehicle } as never);
    const res = await POST(req("/api/access/lpr", capture));
    expect(res.status).toBe(200);
    expect((await res.json()).accessLogId).toBe("91fcf87b-fa1d-4d34-8961-89c136ac203b");
    expect(prisma.accessLog.create).not.toHaveBeenCalled();
  });

  it.each([
    ["confianza baja", { ...capture, confidence: 0.6 }, null, "BAJA_CONFIANZA"],
    ["patente desconocida", capture, "missing", "NO_REGISTRADO"],
    ["vehículo no autorizado", capture, "blocked", "VEHICULO_NO_AUTORIZADO"],
  ])("%s → DENY sin registrar (lo resuelve el guardia)", async (_n, body, state, motivo) => {
    if (state === "missing") vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(null);
    if (state === "blocked") vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({ ...vehicle, authorized: false } as never);
    const res = await POST(req("/api/access/lpr", body));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ veredicto: "DENY", autorizado: false, motivo });
    expect(prisma.accessLog.create).not.toHaveBeenCalled();
  });

  it("rechaza campos fuera del esquema", async () => {
    const res = await POST(req("/api/access/lpr", { ...capture, vehicleId: vehicle.id }));
    expect(res.status).toBe(400);
  });

  it("al superar la cuota LPR responde 429 y registra RATE_LIMITED", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ count: 121, windowStart: new Date() }] as never);
    const res = await POST(req("/api/access/lpr", capture));
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe("RATE_LIMITED");
    expect(securityEvents()).toContain("RATE_LIMITED");
  });
});

describe("POST /api/access/lpr/heartbeat (Fase 9)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("actualiza lastSeenAt y registra LPR_ONLINE al volver a línea", async () => {
    vi.mocked(prisma.lprDevice.findUnique).mockResolvedValue(device({ online: false }) as never);
    const res = await HEARTBEAT(req("/api/access/lpr/heartbeat", { latencyMs: 40 }));
    expect(res.status).toBe(200);
    expect(prisma.lprDevice.update).toHaveBeenCalledWith({
      where: { id: DEVICE_ID },
      data: { lastSeenAt: expect.any(Date), lastLatencyMs: 40 },
    });
    expect(securityEvents()).toContain("LPR_ONLINE");
  });

  it("si ya estaba en línea no registra transición", async () => {
    vi.mocked(prisma.lprDevice.findUnique).mockResolvedValue(device() as never);
    await HEARTBEAT(req("/api/access/lpr/heartbeat", {}));
    expect(prisma.lprDevice.updateMany).not.toHaveBeenCalled();
  });

  it("al superar la cuota LPR_HEARTBEAT responde 429 y registra RATE_LIMITED", async () => {
    vi.mocked(prisma.lprDevice.findUnique).mockResolvedValue(device() as never);
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ count: 61, windowStart: new Date() }] as never);
    const res = await HEARTBEAT(req("/api/access/lpr/heartbeat", { latencyMs: 20 }));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect((await res.json()).code).toBe("RATE_LIMITED");
    expect(securityEvents()).toContain("RATE_LIMITED");
    expect(prisma.lprDevice.update).not.toHaveBeenCalled();
  });
});
