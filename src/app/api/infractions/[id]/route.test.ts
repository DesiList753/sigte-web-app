import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      infraction: {
        findFirst: vi.fn(),
        update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: "9daed04d-4ac0-41cd-820a-92f0d8f99d44", ...data })),
      },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { PATCH } from "./route";
import { ORG_A, ORG_B, auditedIn, onlyInOrg, params, tenantRequest } from "@/test/tenant";
import { withCipher } from "@/test/fixtures";

const openInfraction = {
  id: "9daed04d-4ac0-41cd-820a-92f0d8f99d44",
  userId: "d6d77053-92bc-4af6-8332-8bea8c4c6904",
  status: "OPEN",
  organizationId: ORG_A,
  vehicleId: "99b5202f-f181-4828-8461-3571f0f67f94",
  vehicle: withCipher({ id: "99b5202f-f181-4828-8461-3571f0f67f94", organizationId: ORG_A, plate: "AB1234" }),
};

async function callPatch(
  role: "USER" | "GUARD" | "ADMIN",
  sub: string,
  body: Record<string, unknown>,
  organizationId = ORG_A
) {
  const req = await tenantRequest("/api/infractions/9daed04d-4ac0-41cd-820a-92f0d8f99d44", { role, sub, organizationId }, { method: "PATCH", body });
  return PATCH(req, params({ id: "9daed04d-4ac0-41cd-820a-92f0d8f99d44" }));
}

describe("PATCH /api/infractions/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.infraction.findFirst).mockImplementation(onlyInOrg(ORG_A, openInfraction));
  });

  it("permite al dueño reconocer su propia infracción abierta", async () => {
    const res = await callPatch("USER", "d6d77053-92bc-4af6-8332-8bea8c4c6904", { status: "ACKNOWLEDGED" });
    expect(res.status).toBe(200);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("rechaza a un USER que no es el dueño de la infracción (IDOR)", async () => {
    const res = await callPatch("USER", "user-2", { status: "ACKNOWLEDGED" });
    expect(res.status).toBe(403);
  });

  it("rechaza que un USER intente resolver (solo puede reconocer)", async () => {
    const res = await callPatch("USER", "d6d77053-92bc-4af6-8332-8bea8c4c6904", { status: "RESOLVED" });
    expect(res.status).toBe(403);
  });

  it("permite a ADMIN resolver y guarda trazabilidad de quién resolvió", async () => {
    const res = await callPatch("ADMIN", "admin-1", { status: "RESOLVED", resolution: "pagó la multa" });
    expect(res.status).toBe(200);
    expect(prisma.infraction.update).toHaveBeenCalledWith({
      where: { id: "9daed04d-4ac0-41cd-820a-92f0d8f99d44" },
      data: expect.objectContaining({
        status: "RESOLVED",
        resolvedById: "admin-1",
        resolution: "pagó la multa",
      }),
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(auditedIn(ORG_A, "RESOLVE", "INFRACTION"));
  });

  it("rechaza a un GUARD (solo ADMIN resuelve y USER reconoce)", async () => {
    const res = await callPatch("GUARD", "guard-1", { status: "RESOLVED", resolution: "intento" });
    expect(res.status).toBe(403);
    expect(prisma.infraction.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("un ADMIN de otra organización no puede tocar la infracción", async () => {
    const res = await callPatch("ADMIN", "admin-b", { status: "DISMISSED" }, ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.infraction.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "9daed04d-4ac0-41cd-820a-92f0d8f99d44", organizationId: ORG_B } })
    );
    expect(prisma.infraction.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
