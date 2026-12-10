import { describe, expect, it, vi, beforeEach } from "vitest";
import { Prisma } from "@prisma/client";
import { signQrToken } from "@/lib/qr";

const mockVehicle = withCipher({
  id: "99b5202f-f181-4828-8461-3571f0f67f94",
  plate: "AB1234",
  ownerId: "d6d77053-92bc-4af6-8332-8bea8c4c6904",
  authorized: true,
  currentBlockId: null,
  organizationId: "1880a14e-add6-4978-8853-156bf346bda4",
});

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
    vehicle: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn().mockResolvedValue({}),
      count: vi.fn().mockResolvedValue(0),
    },
    user: { findUnique: vi.fn() },
    accessLog: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({ id: "91fcf87b-fa1d-4d34-8961-89c136ac203b", block: null }),
    },
    parkingBlock: { findFirst: vi.fn() },
    parkingEvent: { findFirst: vi.fn().mockResolvedValue(null) },
    organization: { findUnique: vi.fn().mockResolvedValue({ defaultBlockId: null }) },
    notification: { create: vi.fn().mockResolvedValue({}), createMany: vi.fn() },
    usedNonce: { create: vi.fn().mockResolvedValue({}) },
    securityEvent: { create: vi.fn(async ({ data }) => ({ id: "7d1f3a2b-4c5e-4f6a-8b7c-9d0e1f2a3b4c", ...data })), count: vi.fn().mockResolvedValue(1) },
    membership: { findMany: vi.fn().mockResolvedValue([]) },
  }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET, POST } from "./route";
import { ORG_A, ORG_B, onlyInOrg, params, scopedTo, tenantRequest } from "@/test/tenant";
import { withCipher } from "@/test/fixtures";
import { plateWhere } from "@/lib/pii";

async function post(body: Record<string, unknown>, organizationId = ORG_A) {
  const req = await tenantRequest("/api/access", { role: "GUARD", organizationId }, { method: "POST", body });
  return POST(req, params({}));
}

describe("GET /api/access", () => {
  beforeEach(() => vi.clearAllMocks());

  it("solo lista accesos de la organización de la sesión", async () => {
    await GET(await tenantRequest("/api/access", { role: "GUARD" }), params({}));
    expect(prisma.accessLog.findMany).toHaveBeenCalledWith(scopedTo(ORG_A));
  });

  it("no exporta CSV si el plan no incluye reportes", async () => {
    const req = await tenantRequest("/api/access?format=csv", {
      role: "ADMIN",
      plan: { name: "Profesional", features: ["QR", "INFRACTIONS"] },
    });
    const res = await GET(req, params({}));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("PLAN_FEATURE");
    expect(prisma.accessLog.findMany).not.toHaveBeenCalled();
  });

  it("a un USER además lo limita a sus vehículos", async () => {
    await GET(await tenantRequest("/api/access", { role: "USER", sub: "d6d77053-92bc-4af6-8332-8bea8c4c6904" }), params({}));
    expect(prisma.accessLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: ORG_A, vehicle: { ownerId: "d6d77053-92bc-4af6-8332-8bea8c4c6904" } } })
    );
  });

  it("normaliza el parámetro limit ante valores inválidos o fuera de rango", async () => {
    await GET(await tenantRequest("/api/access?limit=abc", { role: "GUARD" }), params({}));
    expect(prisma.accessLog.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ take: 50 }));

    await GET(await tenantRequest("/api/access?limit=-10", { role: "GUARD" }), params({}));
    expect(prisma.accessLog.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ take: 1 }));

    await GET(await tenantRequest("/api/access?limit=9999", { role: "GUARD" }), params({}));
    expect(prisma.accessLog.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ take: 500 }));
  });
});

const qrFor = async (organizationId = ORG_A, at?: number) =>
  (await signQrToken({ vehicleId: mockVehicle.id, organizationId, issuedBy: mockVehicle.ownerId }, at)).token;

describe("POST /api/access con QR (Fase 6, RQ-05)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.vehicle.findFirst).mockImplementation(onlyInOrg(ORG_A, mockVehicle));
    vi.mocked(prisma.usedNonce.create).mockResolvedValue({} as never);
  });

  it("acepta un QR firmado y vigente y consume su jti en la misma transacción", async () => {
    const res = await post({ qrToken: await qrFor(), method: "QR", direction: "IN" });
    expect(res.status).toBe(201);
    expect(prisma.vehicle.findFirst).toHaveBeenCalledWith({ where: { id: mockVehicle.id, organizationId: ORG_A, archivedAt: null } });
    expect(prisma.usedNonce.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: ORG_A, vehicleId: mockVehicle.id, jti: expect.any(String) }),
    });
  });

  it("un QR ya consumido responde 409 QR_REPLAY y no registra el acceso", async () => {
    vi.mocked(prisma.usedNonce.create).mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "6" })
    );
    const res = await post({ qrToken: await qrFor(), method: "QR", direction: "IN" });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("QR_REPLAY");
    expect(prisma.accessLog.create).not.toHaveBeenCalled();
    expect(prisma.securityEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({ type: "QR_REPLAY", severity: "HIGH" }) });
  });

  it("al llegar a 5 QR_REPLAY en 5 min desde la misma cuenta de guardia, avisa a los ADMIN (RT-01)", async () => {
    vi.mocked(prisma.usedNonce.create).mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "6" })
    );
    vi.mocked(prisma.securityEvent.count).mockResolvedValueOnce(5);
    vi.mocked(prisma.membership.findMany).mockResolvedValueOnce([{ userId: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d" }] as never);
    const res = await post({ qrToken: await qrFor(), method: "QR", direction: "IN" });
    expect(res.status).toBe(409);
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          organizationId: ORG_A,
          userId: "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d",
          kind: "SYSTEM",
          title: "Reutilización repetida de códigos QR",
        }),
      ],
    });
  });

  it("con QR exige el token y rechaza un vehicleId suelto (defecto 2)", async () => {
    const res = await post({ vehicleId: mockVehicle.id, method: "QR", direction: "IN" });
    expect(res.status).toBe(400);
    expect(prisma.accessLog.create).not.toHaveBeenCalled();
  });

  it("rechaza un QR con firma manipulada con 422 (no 401: la PWA lo tomaría como sesión vencida)", async () => {
    const qr = await qrFor();
    const tampered = qr.slice(0, -2) + (qr.endsWith("A") ? "BB" : "AA");
    const res = await post({ qrToken: tampered, method: "QR", direction: "IN" });
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("QR_INVALID");
  });

  it("rechaza un QR expirado con 422 QR_EXPIRED", async () => {
    const res = await post({ qrToken: await qrFor(ORG_A, Date.now() - 6 * 60_000), method: "QR", direction: "IN" });
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("QR_EXPIRED");
  });

  it("no acepta QR si el plan no incluye QR", async () => {
    const req = await tenantRequest(
      "/api/access",
      { role: "GUARD", plan: { name: "Sin QR", features: [] } },
      { method: "POST", body: { qrToken: await qrFor(), method: "QR", direction: "IN" } }
    );
    const res = await POST(req, params({}));
    expect(res.status).toBe(403);
    expect(prisma.vehicle.findFirst).not.toHaveBeenCalled();
  });

  it("no registra el QR de otra organización", async () => {
    const res = await post({ qrToken: await qrFor(), method: "QR", direction: "IN" }, ORG_B);
    expect(res.status).toBe(422);
    expect(prisma.accessLog.create).not.toHaveBeenCalled();
  });

  it("MANUAL exige motivo solo al ingresar (D9)", async () => {
    vi.mocked(prisma.vehicle.findFirst).mockResolvedValue(mockVehicle as never);
    expect((await post({ vehicleId: mockVehicle.id, method: "MANUAL", direction: "IN" })).status).toBe(400);
    expect((await post({ vehicleId: mockVehicle.id, method: "MANUAL", direction: "OUT" })).status).toBe(201);
    expect((await post({ vehicleId: mockVehicle.id, method: "MANUAL", direction: "IN", note: "Barrera averiada" })).status).toBe(201);
  });
});

describe("POST /api/access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(mockVehicle as never);
  });

  it("un USER no puede registrar accesos", async () => {
    const req = await tenantRequest(
      "/api/access",
      { role: "USER", sub: "d6d77053-92bc-4af6-8332-8bea8c4c6904" },
      { method: "POST", body: { plate: "AB1234", method: "PLATE", direction: "IN" } }
    );
    const res = await POST(req, params({}));
    expect(res.status).toBe(403);
    expect(prisma.vehicle.findUnique).not.toHaveBeenCalled();
    expect(prisma.accessLog.create).not.toHaveBeenCalled();
  });

  it("busca la patente dentro de la organización de la sesión", async () => {
    await post({ plate: "ab 1234", method: "PLATE", direction: "IN" });
    expect(prisma.vehicle.findUnique).toHaveBeenCalledWith({
      where: plateWhere(ORG_A, "AB1234"),
    });
  });

  it("rechaza un bloque de otra organización", async () => {
    vi.mocked(prisma.parkingBlock.findFirst).mockImplementation(
      onlyInOrg(ORG_B, { id: "39b6ec31-e578-4e19-8862-3eb7ef5ab984", name: "B", capacity: 10 })
    );
    const res = await post({ plate: "AB1234", method: "PLATE", direction: "IN", blockId: "39b6ec31-e578-4e19-8862-3eb7ef5ab984" });
    expect(res.status).toBe(404);
    expect(prisma.parkingBlock.findFirst).toHaveBeenCalledWith({ where: { id: "39b6ec31-e578-4e19-8862-3eb7ef5ab984", organizationId: ORG_A, archivedAt: null } });
    expect(prisma.accessLog.create).not.toHaveBeenCalled();
  });

  it("guarda la organización en el registro y en la notificación", async () => {
    const res = await post({ plate: "AB1234", method: "PLATE", direction: "OUT" });
    expect(res.status).toBe(201);
    expect(prisma.accessLog.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: ORG_A }) })
    );
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: ORG_A }),
    });
  });

  it("usa el bloque por defecto de su propia organización", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ defaultBlockId: "447fa698-12bc-4edc-84af-0e599e9aad7d" } as never);
    vi.mocked(prisma.parkingBlock.findFirst).mockImplementation(
      onlyInOrg(ORG_A, { id: "447fa698-12bc-4edc-84af-0e599e9aad7d", name: "No definido", capacity: 100 })
    );
    const res = await post({ plate: "AB1234", method: "PLATE", direction: "IN" });
    expect(res.status).toBe(201);
    expect(prisma.organization.findUnique).toHaveBeenCalledWith({
      where: { id: ORG_A },
      select: { defaultBlockId: true },
    });
    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: mockVehicle.id },
      data: { currentBlockId: "447fa698-12bc-4edc-84af-0e599e9aad7d" },
    });
  });

  it("impide el ingreso si el bloque está desactivado o cerrado por un evento activo, pero permite la salida", async () => {
    vi.mocked(prisma.parkingBlock.findFirst).mockImplementation(
      onlyInOrg(ORG_A, { id: "087eae96-bca8-48ba-8273-75a46cb19193", name: "Estacionamiento 1", capacity: 50, active: true })
    );
    vi.mocked(prisma.parkingEvent.findFirst).mockResolvedValueOnce({
      id: "203d46f7-ec75-4e52-8fc0-289ae8ae8f9d",
      title: "Urgencia eléctrica",
      kind: "EMERGENCY",
      endsAt: null,
    } as never);

    const denied = await post({ plate: "AB1234", method: "PLATE", direction: "IN", blockId: "087eae96-bca8-48ba-8273-75a46cb19193" });
    expect(denied.status).toBe(409);
    expect((await denied.json()).error).toMatch(/Urgencia eléctrica/);
    expect(prisma.accessLog.create).not.toHaveBeenCalled();

    const exitRes = await post({ plate: "AB1234", method: "PLATE", direction: "OUT", blockId: "087eae96-bca8-48ba-8273-75a46cb19193" });
    expect(exitRes.status).toBe(201);
  });

  it("solo considera bloques del evento que siguen cerrados, de su organización", async () => {
    vi.mocked(prisma.parkingBlock.findFirst).mockImplementation(
      onlyInOrg(ORG_A, { id: "087eae96-bca8-48ba-8273-75a46cb19193", name: "Estacionamiento 1", capacity: 50, active: true })
    );
    await post({ plate: "AB1234", method: "PLATE", direction: "IN", blockId: "087eae96-bca8-48ba-8273-75a46cb19193" });
    expect(prisma.parkingEvent.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: ORG_A,
          blocks: { some: { blockId: "087eae96-bca8-48ba-8273-75a46cb19193", releasedAt: null } },
        }),
      })
    );
  });
});

describe("POST /api/access y datos personales (Fase 5)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("la notificación al dueño lleva la patente enmascarada, nunca en claro", async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(mockVehicle as never);
    await post({ plate: "AB1234", method: "PLATE", direction: "OUT" });
    const msg = vi.mocked(prisma.notification.create).mock.calls[0][0].data.message as string;
    expect(msg).toContain("AB**34");
    expect(msg).not.toContain("AB1234");
  });

  it("el acceso queda sellado en la cadena dentro de la misma transacción", async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(mockVehicle as never);
    await post({ plate: "AB1234", method: "PLATE", direction: "OUT" });
    expect(prisma.securityAuditLog.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ eventType: "ACCESS_REGISTERED", payload: expect.objectContaining({ table: "AccessLog", rowDigest: expect.any(String) }) })],
    });
  });
});
