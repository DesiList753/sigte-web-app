import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      vehicle: {
        findFirst: vi.fn(),
        update: vi.fn(async ({ data }: { data: object }) => ({ ...ownedVehicle, ...data })),
        delete: vi.fn().mockResolvedValue({ id: "99b5202f-f181-4828-8461-3571f0f67f94" }),
      },
      notification: { create: vi.fn().mockResolvedValue({}) },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { DELETE, PATCH } from "./route";
import { ORG_A, ORG_B, auditedIn, onlyInOrg, params, tenantRequest } from "@/test/tenant";
import { withCipher } from "@/test/fixtures";

const ownedVehicle = withCipher({ id: "99b5202f-f181-4828-8461-3571f0f67f94", ownerId: "d6d77053-92bc-4af6-8332-8bea8c4c6904", plate: "AB1234", organizationId: ORG_A, status: "APPROVED" });
const pendingVehicle = { ...ownedVehicle, status: "PENDING" };

async function callPatch(
  role: "USER" | "GUARD" | "ADMIN",
  sub: string,
  body: Record<string, unknown> = { color: "Rojo" },
  organizationId = ORG_A
) {
  const req = await tenantRequest("/api/vehicles/99b5202f-f181-4828-8461-3571f0f67f94", { role, sub, organizationId }, { method: "PATCH", body });
  return PATCH(req, params({ id: "99b5202f-f181-4828-8461-3571f0f67f94" }));
}

async function callDelete(role: "USER" | "GUARD" | "ADMIN", sub: string, organizationId = ORG_A) {
  const req = await tenantRequest("/api/vehicles/99b5202f-f181-4828-8461-3571f0f67f94", { role, sub, organizationId }, { method: "DELETE" });
  return DELETE(req, params({ id: "99b5202f-f181-4828-8461-3571f0f67f94" }));
}

describe("PATCH /api/vehicles/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.vehicle.findFirst).mockImplementation(onlyInOrg(ORG_A, ownedVehicle));
  });

  it("permite al dueño editar su propio vehículo", async () => {
    const res = await callPatch("USER", "d6d77053-92bc-4af6-8332-8bea8c4c6904");
    expect(res.status).toBe(200);
  });

  it("rechaza a un USER que no es el dueño (IDOR)", async () => {
    const res = await callPatch("USER", "cfc0e503-c26d-5c01-a960-ade969677185");
    expect(res.status).toBe(403);
  });

  it("un USER no puede cambiar la autorización de su vehículo", async () => {
    const res = await callPatch("USER", "d6d77053-92bc-4af6-8332-8bea8c4c6904", { authorized: true });
    expect(res.status).toBe(403);
    expect(prisma.vehicle.update).not.toHaveBeenCalled();
  });

  it("permite a GUARD editar un vehículo que no es suyo", async () => {
    const res = await callPatch("GUARD", "2e98003e-b65c-535c-a204-2f4b3fd96a69", { authorized: false });
    expect(res.status).toBe(200);
  });

  it("permite a ADMIN editar cualquier vehículo de su organización", async () => {
    const res = await callPatch("ADMIN", "f6a3266e-ad53-4628-8b1b-126064854c85");
    expect(res.status).toBe(200);
  });

  it("un ADMIN de otra organización no puede editar el vehículo", async () => {
    const res = await callPatch("ADMIN", "ab0ad969-64d9-5fe1-aa2a-7329a0ae4c88", { authorized: true }, ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.vehicle.findFirst).toHaveBeenCalledWith({ where: { id: "99b5202f-f181-4828-8461-3571f0f67f94", organizationId: ORG_B, archivedAt: null } });
    expect(prisma.vehicle.update).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/vehicles/[id] con una solicitud de vehículo", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.vehicle.findFirst).mockImplementation(onlyInOrg(ORG_A, pendingVehicle));
  });

  it("el ADMIN aprueba: autoriza el vehículo, avisa al dueño y deja auditoría", async () => {
    const res = await callPatch("ADMIN", "826193cd-96a9-5e39-a174-2fc405b86eed", { status: "APPROVED" });
    expect(res.status).toBe(200);
    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: "99b5202f-f181-4828-8461-3571f0f67f94" },
      data: { status: "APPROVED", authorized: true },
    });
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: ORG_A, userId: "d6d77053-92bc-4af6-8332-8bea8c4c6904" }),
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(auditedIn(ORG_A, "UPDATE", "VEHICLE"));
  });

  it("el ADMIN rechaza y el vehículo queda sin autorización", async () => {
    await callPatch("ADMIN", "826193cd-96a9-5e39-a174-2fc405b86eed", { status: "REJECTED", authorized: true });
    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: "99b5202f-f181-4828-8461-3571f0f67f94" },
      data: { status: "REJECTED", authorized: false },
    });
  });

  it("ni el dueño ni un GUARD pueden responder la solicitud", async () => {
    expect((await callPatch("USER", "d6d77053-92bc-4af6-8332-8bea8c4c6904", { status: "APPROVED" })).status).toBe(403);
    expect((await callPatch("GUARD", "2e98003e-b65c-535c-a204-2f4b3fd96a69", { status: "APPROVED" })).status).toBe(403);
    expect(prisma.vehicle.update).not.toHaveBeenCalled();
  });

  it("no se puede autorizar un vehículo pendiente saltándose la aprobación", async () => {
    const res = await callPatch("GUARD", "2e98003e-b65c-535c-a204-2f4b3fd96a69", { authorized: true });
    expect(res.status).toBe(409);
    expect(prisma.vehicle.update).not.toHaveBeenCalled();
  });

  it("un ADMIN de otra organización no puede aprobar el vehículo", async () => {
    const res = await callPatch("ADMIN", "ab0ad969-64d9-5fe1-aa2a-7329a0ae4c88", { status: "APPROVED" }, ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.vehicle.update).not.toHaveBeenCalled();
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/vehicles/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.vehicle.findFirst).mockImplementation(onlyInOrg(ORG_A, ownedVehicle));
  });

  it("permite al dueño eliminar su propio vehículo", async () => {
    const res = await callDelete("USER", "d6d77053-92bc-4af6-8332-8bea8c4c6904");
    expect(res.status).toBe(200);
    // Fase 2: se archiva; los accesos e infracciones del vehículo no se borran.
    expect(prisma.vehicle.delete).not.toHaveBeenCalled();
    expect(prisma.vehicle.update).toHaveBeenCalledWith({
      where: { id: expect.any(String) },
      data: { archivedAt: expect.any(Date), authorized: false, currentBlockId: null, activePlateIndex: null },
    });
  });

  it("rechaza a un USER que no es el dueño (IDOR)", async () => {
    const res = await callDelete("USER", "cfc0e503-c26d-5c01-a960-ade969677185");
    expect(res.status).toBe(403);
  });

  it("permite a ADMIN eliminar cualquier vehículo de su organización", async () => {
    const res = await callDelete("ADMIN", "f6a3266e-ad53-4628-8b1b-126064854c85");
    expect(res.status).toBe(200);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(auditedIn(ORG_A, "DELETE", "VEHICLE"));
  });

  it("un ADMIN de otra organización no puede eliminar el vehículo", async () => {
    const res = await callDelete("ADMIN", "ab0ad969-64d9-5fe1-aa2a-7329a0ae4c88", ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.vehicle.delete).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
