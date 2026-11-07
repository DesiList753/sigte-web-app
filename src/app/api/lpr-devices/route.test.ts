import { describe, expect, it, vi, beforeEach } from "vitest";
import { hashLprKey } from "@/lib/lpr";
import { ORG_A, params, tenantRequest } from "@/test/tenant";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

const DEVICE_ID = "3b7f1c2a-9d4e-4f5a-8b6c-7d8e9f0a1b2c";
const stored = {
  id: DEVICE_ID,
  organizationId: ORG_A,
  name: "Cámara principal",
  gateLabel: "Acceso norte",
  blockId: null,
  block: null,
  keyPrefix: "abcdEFGH",
  keyHash: "f".repeat(64),
  active: true,
  online: true,
  lastSeenAt: new Date(Date.now() - 60_000),
  lastLatencyMs: null,
  revokedAt: null,
  createdAt: new Date(0),
};

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      lprDevice: {
        findMany: vi.fn(),
        findFirst: vi.fn(),
        create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...stored, ...data, block: null })),
        update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...stored, ...data, block: null })),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      parkingBlock: { findFirst: vi.fn() },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET, POST } from "./route";
import { PATCH } from "./[id]/route";
import { GET as STATUS } from "./status/route";

describe("/api/lpr-devices (Fase 9)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.lprDevice.findMany).mockResolvedValue([stored] as never);
    vi.mocked(prisma.lprDevice.findFirst).mockResolvedValue(stored as never);
  });

  it("el alta devuelve la clave una sola vez y guarda solo su hash", async () => {
    const req = await tenantRequest("/api/lpr-devices", { role: "ADMIN" }, { method: "POST", body: { name: "Cámara 1", gateLabel: "Norte" } });
    const res = await POST(req, params({}));
    expect(res.status).toBe(201);
    const { apiKey, device } = await res.json();
    const data = vi.mocked(prisma.lprDevice.create).mock.calls[0][0].data as Record<string, unknown>;
    expect(data.keyHash).toBe(hashLprKey(apiKey));
    expect(JSON.stringify(data)).not.toContain(apiKey);
    expect(device.keyHash).toBeUndefined();
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });

  it("el listado nunca incluye el hash", async () => {
    const res = await GET(await tenantRequest("/api/lpr-devices", { role: "ADMIN" }), params({}));
    expect(JSON.stringify(await res.json())).not.toContain("keyHash");
  });

  it("un GUARD no administra cámaras y sin el plan LPR nadie puede", async () => {
    expect((await GET(await tenantRequest("/api/lpr-devices", { role: "GUARD" }), params({}))).status).toBe(403);
    const noPlan = await tenantRequest("/api/lpr-devices", { role: "ADMIN", plan: { name: "Básico", features: ["QR"] } });
    expect((await GET(noPlan, params({}))).status).toBe(403);
  });

  it("rotar cambia el hash y devuelve la clave nueva; revocar no devuelve clave", async () => {
    const rot = await PATCH(await tenantRequest(`/api/lpr-devices/${DEVICE_ID}`, { role: "ADMIN" }, { method: "PATCH", body: { action: "rotate" } }), params({ id: DEVICE_ID }));
    const rotated = await rot.json();
    expect(rotated.apiKey).toMatch(/^sigte_lpr_/);
    expect(vi.mocked(prisma.lprDevice.update).mock.calls[0][0].data).toMatchObject({ keyHash: hashLprKey(rotated.apiKey) });

    const rev = await PATCH(await tenantRequest(`/api/lpr-devices/${DEVICE_ID}`, { role: "ADMIN" }, { method: "PATCH", body: { action: "revoke" } }), params({ id: DEVICE_ID }));
    expect((await rev.json()).apiKey).toBeUndefined();
    expect(vi.mocked(prisma.lprDevice.update).mock.calls[1][0].data).toMatchObject({ revokedAt: expect.any(Date), active: false });
  });

  it("el estado marca fuera de línea sin heartbeat en 5 s y registra LPR_OFFLINE una vez", async () => {
    const res = await STATUS(await tenantRequest("/api/lpr-devices/status", { role: "GUARD" }), params({}));
    const body = await res.json();
    expect(body.devices[0]).toMatchObject({ gateLabel: "Acceso norte", online: false });
    expect(prisma.lprDevice.updateMany).toHaveBeenCalledWith({ where: { id: DEVICE_ID, online: true }, data: { online: false } });
    const types = vi.mocked(prisma.securityEvent.create).mock.calls.map(([a]) => (a as { data: { type: string } }).data.type);
    expect(types).toContain("LPR_OFFLINE");
  });
});
