import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      vehicle: {
        findMany: vi.fn().mockResolvedValue([]),
        findUnique: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: "834d08f9-915b-4b0b-88ad-df1a6aa8a8a5", ...data })),
      },
      membership: { findUnique: vi.fn(), findMany: vi.fn().mockResolvedValue([{ userId: "1806ef2b-fe38-460e-85e3-7dd0c2aa14eb" }]) },
      organization: { findUnique: vi.fn().mockResolvedValue({ vehicleApproval: false }) },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET, POST } from "./route";
import { ORG_A, ORG_B, auditedIn, onlyMemberOf, params, scopedTo, tenantRequest } from "@/test/tenant";
import { plateWhere } from "@/lib/pii";

async function post(role: "USER" | "ADMIN", body: Record<string, unknown>, sub?: string) {
  const req = await tenantRequest("/api/vehicles", { role, sub }, { method: "POST", body });
  return POST(req, params({}));
}

describe("GET /api/vehicles", () => {
  beforeEach(() => vi.clearAllMocks());

  it("solo lista vehículos de la organización de la sesión", async () => {
    await GET(await tenantRequest("/api/vehicles?inside=true", { role: "GUARD" }), params({}));
    expect(prisma.vehicle.findMany).toHaveBeenCalledWith(scopedTo(ORG_A));
  });

  it("a un USER lo limita a sus vehículos", async () => {
    await GET(await tenantRequest("/api/vehicles", { role: "USER", sub: "ba513e5d-1619-4430-8d09-0b44b34598d5" }), params({}));
    expect(prisma.vehicle.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: ORG_A, archivedAt: null, ownerId: "ba513e5d-1619-4430-8d09-0b44b34598d5" } })
    );
  });

  it("en vista guardia rechaza ?credential= si la organización no usa credenciales", async () => {
    const res = await GET(
      await tenantRequest("/api/vehicles?credential=USR-0001", { role: "GUARD", credentials: false }),
      params({})
    );
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("CREDENTIALS_OFF");
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();
  });

  it("en vista guardia, ?q= no consulta credenciales cuando están desactivadas", async () => {
    const res = await GET(
      await tenantRequest("/api/vehicles?q=USR-0001", { role: "GUARD", credentials: false }),
      params({})
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ vehicles: [] });
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();
  });
});

describe("POST /api/vehicles", () => {
  beforeEach(() => vi.clearAllMocks());

  it("con aprobación de vehículos, el de un USER queda pendiente y avisa a la administración", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValueOnce({ vehicleApproval: true } as never);
    const res = await post("USER", { plate: "AB1234", authorized: true }, "779d1071-12d9-5183-94ae-b8f3d6b2cf71");
    expect(res.status).toBe(201);
    expect(prisma.organization.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: ORG_A } })
    );
    expect(prisma.vehicle.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ organizationId: ORG_A, status: "PENDING", authorized: false }),
      })
    );
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ organizationId: ORG_A, userId: "1806ef2b-fe38-460e-85e3-7dd0c2aa14eb" })],
    });
  });

  it("avisa a la administración al llegar al 80 % de los vehículos del plan", async () => {
    vi.mocked(prisma.vehicle.count).mockResolvedValueOnce(23).mockResolvedValueOnce(24);
    const req = await tenantRequest(
      "/api/vehicles",
      { role: "ADMIN", plan: { name: "Gratis", maxVehicles: 30 } },
      { method: "POST", body: { plate: "AB1234" } }
    );
    const res = await POST(req, params({}));
    expect(res.status).toBe(201);
    expect(prisma.vehicle.count).toHaveBeenLastCalledWith({ where: { organizationId: ORG_A, archivedAt: null } });
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ organizationId: ORG_A, userId: "1806ef2b-fe38-460e-85e3-7dd0c2aa14eb", title: "Quedan pocos cupos de vehículos" })],
    });
  });

  it("no repite el aviso antes ni después del 80 %", async () => {
    for (const used of [22, 25]) {
      vi.mocked(prisma.vehicle.count).mockResolvedValueOnce(used - 1).mockResolvedValueOnce(used);
      const req = await tenantRequest(
        "/api/vehicles",
        { role: "ADMIN", plan: { name: "Gratis", maxVehicles: 30 } },
        { method: "POST", body: { plate: "AB1234" } }
      );
      await POST(req, params({}));
    }
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });

  it("el vehículo que registra un ADMIN no pasa por aprobación", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ vehicleApproval: true } as never);
    await post("ADMIN", { plate: "AB1234" });
    const created = vi.mocked(prisma.vehicle.create).mock.calls[0][0] as { data: Record<string, unknown> };
    expect(created.data.status).toBeUndefined();
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ vehicleApproval: false } as never);
  });

  it("crea el vehículo en la organización de la sesión", async () => {
    const res = await post("USER", { plate: "ab 1234" }, "ba513e5d-1619-4430-8d09-0b44b34598d5");
    expect(res.status).toBe(201);
    expect(prisma.vehicle.findUnique).toHaveBeenCalledWith({
      where: plateWhere(ORG_A, "AB1234"),
    });
    expect(prisma.vehicle.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ organizationId: ORG_A, ownerId: "ba513e5d-1619-4430-8d09-0b44b34598d5" }) })
    );
    expect(prisma.auditLog.create).toHaveBeenCalledWith(auditedIn(ORG_A, "CREATE", "VEHICLE"));
  });

  it("no registra vehículos si el plan llegó al tope", async () => {
    vi.mocked(prisma.vehicle.count).mockResolvedValueOnce(150);
    const req = await tenantRequest(
      "/api/vehicles",
      { role: "USER", sub: "ba513e5d-1619-4430-8d09-0b44b34598d5", plan: { name: "Básico", maxVehicles: 150 } },
      { method: "POST", body: { plate: "AB1234" } }
    );
    const res = await POST(req, params({}));
    expect(res.status).toBe(403);
    expect(prisma.vehicle.count).toHaveBeenCalledWith({ where: { organizationId: ORG_A, archivedAt: null } });
    expect(prisma.vehicle.create).not.toHaveBeenCalled();
  });

  it("un ADMIN no puede asignar un dueño de otra organización", async () => {
    vi.mocked(prisma.membership.findUnique).mockImplementation(onlyMemberOf(ORG_B, { userId: "2549140f-3853-4bd8-8593-0f68ab627390" }));
    const res = await post("ADMIN", { plate: "AB1234", ownerId: "2549140f-3853-4bd8-8593-0f68ab627390" });
    expect(res.status).toBe(404);
    expect(prisma.vehicle.create).not.toHaveBeenCalled();
  });

  it("un USER no puede autorizar su vehículo al crearlo", async () => {
    await post("USER", { plate: "AB1234", authorized: false }, "ba513e5d-1619-4430-8d09-0b44b34598d5");
    expect(prisma.vehicle.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ authorized: undefined }) })
    );
  });
});
