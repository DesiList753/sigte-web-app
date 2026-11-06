import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
    vehicle: { findFirst: vi.fn(), update: vi.fn().mockResolvedValue({}) },
    parkingBlock: { findFirst: vi.fn() },
    parkingEvent: { findFirst: vi.fn().mockResolvedValue(null) },
    accessLog: { create: vi.fn().mockResolvedValue({}) },
  }),
  };
});

import { prisma } from "@/lib/prisma";
import { POST } from "./route";
import { ORG_A, ORG_B, onlyInOrg, params, tenantRequest } from "@/test/tenant";
import { withCipher } from "@/test/fixtures";

const insideVehicle = withCipher({
  id: "99b5202f-f181-4828-8461-3571f0f67f94",
  plate: "AB1234",
  ownerId: "d6d77053-92bc-4af6-8332-8bea8c4c6904",
  authorized: true,
  organizationId: ORG_A,
  currentBlockId: "02d32562-c399-4deb-80ff-95d69b636815",
  currentBlock: { id: "02d32562-c399-4deb-80ff-95d69b636815", name: "A" },
});

async function move(blockId: string, organizationId = ORG_A) {
  const req = await tenantRequest(
    "/api/vehicles/99b5202f-f181-4828-8461-3571f0f67f94/move",
    { role: "GUARD", organizationId },
    { method: "POST", body: { blockId } }
  );
  return POST(req, params({ id: "99b5202f-f181-4828-8461-3571f0f67f94" }));
}

describe("POST /api/vehicles/[id]/move", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.vehicle.findFirst).mockImplementation(onlyInOrg(ORG_A, insideVehicle));
  });

  it("un guardia de otra organización no puede mover el vehículo", async () => {
    const res = await move("39b6ec31-e578-4e19-8862-3eb7ef5ab984", ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.vehicle.update).not.toHaveBeenCalled();
  });

  it("no mueve el vehículo a un bloque de otra organización", async () => {
    vi.mocked(prisma.parkingBlock.findFirst).mockImplementation(onlyInOrg(ORG_B, { id: "39b6ec31-e578-4e19-8862-3eb7ef5ab984", name: "B" }));
    const res = await move("39b6ec31-e578-4e19-8862-3eb7ef5ab984");
    expect(res.status).toBe(404);
    expect(prisma.parkingBlock.findFirst).toHaveBeenCalledWith({ where: { id: "39b6ec31-e578-4e19-8862-3eb7ef5ab984", organizationId: ORG_A, archivedAt: null } });
    expect(prisma.vehicle.update).not.toHaveBeenCalled();
  });

  it("registra la reubicación con la organización de la sesión", async () => {
    vi.mocked(prisma.parkingBlock.findFirst).mockImplementation(onlyInOrg(ORG_A, { id: "ddd30577-5cb3-4cb6-8b2c-6ce0900926e5", name: "C" }));
    const res = await move("ddd30577-5cb3-4cb6-8b2c-6ce0900926e5");
    expect(res.status).toBe(200);
    expect(prisma.accessLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: ORG_A, blockId: "ddd30577-5cb3-4cb6-8b2c-6ce0900926e5" }),
    });
  });

  it("impide trasladar a un bloque desactivado o cerrado por evento", async () => {
    vi.mocked(prisma.parkingBlock.findFirst).mockImplementation(
      onlyInOrg(ORG_A, { id: "ddd30577-5cb3-4cb6-8b2c-6ce0900926e5", name: "C", active: false })
    );
    const res = await move("ddd30577-5cb3-4cb6-8b2c-6ce0900926e5");
    expect(res.status).toBe(409);
    expect(prisma.vehicle.update).not.toHaveBeenCalled();
  });
});
