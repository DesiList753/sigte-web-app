import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      organization: { findUnique: vi.fn().mockResolvedValue({ defaultBlockId: "447fa698-12bc-4edc-84af-0e599e9aad7d" }) },
      parkingBlock: {
        findFirst: vi.fn(),
        findUnique: vi.fn().mockResolvedValue(null),
        update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: "02d32562-c399-4deb-80ff-95d69b636815", ...data })),
        delete: vi.fn().mockResolvedValue({}),
      },
      vehicle: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { DELETE, PATCH } from "./route";
import { ORG_A, ORG_B, auditedIn, onlyInOrg, params, tenantRequest } from "@/test/tenant";

const blockA = { id: "02d32562-c399-4deb-80ff-95d69b636815", name: "A", capacity: 10, organizationId: ORG_A, defaultOf: null };

async function patch(id: string, body: Record<string, unknown>, organizationId = ORG_A) {
  const req = await tenantRequest(`/api/parking/${id}`, { role: "ADMIN", organizationId }, { method: "PATCH", body });
  return PATCH(req, params({ id }));
}

async function remove(id: string, organizationId = ORG_A) {
  const req = await tenantRequest(`/api/parking/${id}`, { role: "ADMIN", organizationId }, { method: "DELETE" });
  return DELETE(req, params({ id }));
}

describe("PATCH /api/parking/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.parkingBlock.findFirst).mockImplementation(onlyInOrg(ORG_A, blockA));
  });

  it("un ADMIN de otra organización no puede editar el bloque", async () => {
    const res = await patch("02d32562-c399-4deb-80ff-95d69b636815", { capacity: 99 }, ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.parkingBlock.update).not.toHaveBeenCalled();
  });

  it("marcarlo por defecto lo conecta a su organización", async () => {
    const res = await patch("02d32562-c399-4deb-80ff-95d69b636815", { isDefault: true });
    expect(res.status).toBe(200);
    expect(prisma.parkingBlock.update).toHaveBeenCalledWith({
      where: { id: "02d32562-c399-4deb-80ff-95d69b636815" },
      data: { defaultOf: { connect: { id: ORG_A } } },
    });
  });

  it("no deja a la organización sin bloque por defecto", async () => {
    vi.mocked(prisma.parkingBlock.findFirst).mockResolvedValue({ ...blockA, defaultOf: { id: ORG_A } } as never);
    const res = await patch("02d32562-c399-4deb-80ff-95d69b636815", { isDefault: false });
    expect(res.status).toBe(400);
    expect(prisma.parkingBlock.update).not.toHaveBeenCalled();
  });

  it("permite desactivar manualmente el ingreso de un bloque y audita SUSPEND", async () => {
    const res = await patch("02d32562-c399-4deb-80ff-95d69b636815", { active: false });
    expect(res.status).toBe(200);
    expect(prisma.parkingBlock.update).toHaveBeenCalledWith({
      where: { id: "02d32562-c399-4deb-80ff-95d69b636815" },
      data: { active: false },
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(auditedIn(ORG_A, "SUSPEND", "PARKING_BLOCK"));
  });
});

describe("DELETE /api/parking/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.parkingBlock.findFirst).mockImplementation(onlyInOrg(ORG_A, blockA));
  });

  it("un ADMIN de otra organización no puede borrar el bloque", async () => {
    const res = await remove("02d32562-c399-4deb-80ff-95d69b636815", ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.parkingBlock.delete).not.toHaveBeenCalled();
  });

  it("no permite borrar el bloque por defecto", async () => {
    vi.mocked(prisma.parkingBlock.findFirst).mockResolvedValue({ ...blockA, id: "447fa698-12bc-4edc-84af-0e599e9aad7d" } as never);
    const res = await remove("447fa698-12bc-4edc-84af-0e599e9aad7d");
    expect(res.status).toBe(400);
    expect(prisma.parkingBlock.delete).not.toHaveBeenCalled();
  });

  it("mueve los vehículos al bloque por defecto de la misma organización", async () => {
    const res = await remove("02d32562-c399-4deb-80ff-95d69b636815");
    expect(res.status).toBe(200);
    expect(prisma.vehicle.updateMany).toHaveBeenCalledWith({
      where: { organizationId: ORG_A, currentBlockId: "02d32562-c399-4deb-80ff-95d69b636815" },
      data: { currentBlockId: "447fa698-12bc-4edc-84af-0e599e9aad7d" },
    });
    // Borrado lógico (D10): se archiva y se libera el nombre; nunca se borra físicamente.
    expect(prisma.parkingBlock.delete).not.toHaveBeenCalled();
    expect(prisma.parkingBlock.update).toHaveBeenCalledWith({
      where: { id: "02d32562-c399-4deb-80ff-95d69b636815" },
      data: expect.objectContaining({ archivedAt: expect.any(Date), active: false, name: expect.stringContaining("(archivado ") }),
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(auditedIn(ORG_A, "DELETE", "PARKING_BLOCK"));
  });
});
