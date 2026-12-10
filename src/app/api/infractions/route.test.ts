import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
    infraction: {
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockResolvedValue({ id: "9daed04d-4ac0-41cd-820a-92f0d8f99d44" }),
    },
    vehicle: { findFirst: vi.fn(), findUnique: vi.fn() },
    notification: { create: vi.fn().mockResolvedValue({}) },
  }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET, POST } from "./route";
import { ORG_A, ORG_B, onlyInOrg, params, scopedTo, tenantRequest } from "@/test/tenant";
import { withCipher } from "@/test/fixtures";
import { plateWhere } from "@/lib/pii";

const vehicleB = withCipher({ id: "e2ffbe0e-d97a-4306-89a2-432649482f6e", plate: "BB1111", ownerId: "2549140f-3853-4bd8-8593-0f68ab627390", organizationId: ORG_B });

async function post(body: Record<string, unknown>) {
  const req = await tenantRequest("/api/infractions", { role: "GUARD" }, { method: "POST", body });
  return POST(req, params({}));
}

describe("GET /api/infractions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("solo lista infracciones de la organización de la sesión", async () => {
    await GET(await tenantRequest("/api/infractions", { role: "ADMIN" }), params({}));
    expect(prisma.infraction.findMany).toHaveBeenCalledWith(scopedTo(ORG_A));
  });

  it("no muestra infracciones si el plan no las incluye", async () => {
    const req = await tenantRequest("/api/infractions", { role: "ADMIN", plan: { name: "Básico", features: ["QR"] } });
    const res = await GET(req, params({}));
    expect(res.status).toBe(403);
    expect(prisma.infraction.findMany).not.toHaveBeenCalled();
  });

  it("a un USER lo limita a sus infracciones", async () => {
    await GET(await tenantRequest("/api/infractions", { role: "USER", sub: "ba513e5d-1619-4430-8d09-0b44b34598d5" }), params({}));
    expect(prisma.infraction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: ORG_A, userId: "ba513e5d-1619-4430-8d09-0b44b34598d5" } })
    );
  });

  it("a un GUARD lo limita a las infracciones que registró", async () => {
    await GET(await tenantRequest("/api/infractions", { role: "GUARD", sub: "0f1e2d3c-4b5a-4c6d-8e7f-9a0b1c2d3e4f" }), params({}));
    expect(prisma.infraction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: ORG_A, guardId: "0f1e2d3c-4b5a-4c6d-8e7f-9a0b1c2d3e4f" } })
    );
  });
});

describe("POST /api/infractions", () => {
  beforeEach(() => vi.clearAllMocks());

  it("no registra infracciones a vehículos de otra organización", async () => {
    vi.mocked(prisma.vehicle.findFirst).mockImplementation(onlyInOrg(ORG_B, vehicleB));
    const res = await post({ vehicleId: vehicleB.id, type: "OTHER", description: "Prueba" });
    expect(res.status).toBe(404);
    expect(prisma.infraction.create).not.toHaveBeenCalled();
  });

  it("busca la patente en su organización y guarda la organización", async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue({ ...vehicleB, organizationId: ORG_A } as never);
    const res = await post({ plate: "bb1111", type: "OTHER", description: "Prueba" });
    expect(res.status).toBe(201);
    expect(prisma.vehicle.findUnique).toHaveBeenCalledWith({
      where: plateWhere(ORG_A, "BB1111"),
    });
    expect(prisma.infraction.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: ORG_A }),
    });
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: ORG_A }),
    });
  });
});
