import { describe, expect, it, vi, beforeEach } from "vitest";
import { verifyQrToken } from "@/lib/qr";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
    vehicle: { findFirst: vi.fn() },
  }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET } from "./route";
import { ORG_A, ORG_B, onlyInOrg, params, tenantRequest } from "@/test/tenant";
import { withCipher } from "@/test/fixtures";

const ownedVehicle = withCipher({ id: "99b5202f-f181-4828-8461-3571f0f67f94", ownerId: "d6d77053-92bc-4af6-8332-8bea8c4c6904", plate: "AB1234", organizationId: ORG_A });

async function callGet(
  role: "USER" | "GUARD" | "ADMIN",
  sub: string,
  vehicleId = "99b5202f-f181-4828-8461-3571f0f67f94",
  organizationId = ORG_A
) {
  const req = await tenantRequest(`/api/qr?vehicleId=${vehicleId}`, { role, sub, organizationId });
  return GET(req, params({}));
}

describe("GET /api/qr", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.vehicle.findFirst).mockImplementation(onlyInOrg(ORG_A, ownedVehicle));
  });

  it("genera un QR firmado y valido para el dueño del vehiculo", async () => {
    const res = await callGet("USER", "d6d77053-92bc-4af6-8332-8bea8c4c6904");
    expect(res.status).toBe(200);
    const body = await res.json();
    // Fase 6: la respuesta solo lleva la patente enmascarada.
    expect(body.vehicle.plate).toBe("AB**34");

    const verified = await verifyQrToken(body.token, ORG_A);
    expect(verified).toMatchObject({ ok: true, vehicleId: "99b5202f-f181-4828-8461-3571f0f67f94", issuedBy: "d6d77053-92bc-4af6-8332-8bea8c4c6904" });
    expect(body.expiresAt).toBe((verified as { expiresAt: Date }).expiresAt.getTime());
  });

  it("rechaza a un USER que no es el dueño del vehiculo", async () => {
    const res = await callGet("USER", "user-2");
    expect(res.status).toBe(403);
  });

  it("permite a un GUARD generar el QR de un vehiculo de su organización", async () => {
    const res = await callGet("GUARD", "guard-1");
    expect(res.status).toBe(200);
  });

  it("un GUARD de otra organización no puede generar el QR", async () => {
    const res = await callGet("GUARD", "ab591e7f-d4b1-4a35-87d3-3ecc1609227c", "99b5202f-f181-4828-8461-3571f0f67f94", ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.vehicle.findFirst).toHaveBeenCalledWith({ where: { id: "99b5202f-f181-4828-8461-3571f0f67f94", organizationId: ORG_B, archivedAt: null } });
  });

  it("no genera QR si el plan no incluye QR", async () => {
    const req = await tenantRequest("/api/qr?vehicleId=99b5202f-f181-4828-8461-3571f0f67f94", {
      role: "USER",
      sub: "d6d77053-92bc-4af6-8332-8bea8c4c6904",
      plan: { name: "Básico", features: [] },
    });
    const res = await GET(req, params({}));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("PLAN_FEATURE");
    expect(prisma.vehicle.findFirst).not.toHaveBeenCalled();
  });

  it("responde 404 si el vehiculo no existe", async () => {
    vi.mocked(prisma.vehicle.findFirst).mockResolvedValue(null);
    const res = await callGet("USER", "d6d77053-92bc-4af6-8332-8bea8c4c6904", "29bd62a1-bed7-46e3-87b5-1dabcb8eb342");
    expect(res.status).toBe(404);
  });
});
