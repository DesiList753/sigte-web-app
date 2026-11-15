/**
 * Evidencia de RQ-03 (RT-03 / D7): todo lo que recibe un GUARD en caseta se
 * limita al veredicto minimizado. Falla si aparece cualquier clave fuera de
 * GUARD_VERDICT_KEYS o si se cuela un correo, credencial, RUT o el nombre completo.
 * La patente sí va completa: es el dato operativo con que se coteja el vehículo.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));
vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      vehicle: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
      membership: { findUnique: vi.fn() },
      infraction: { count: vi.fn().mockResolvedValue(3) },
      usedNonce: { findUnique: vi.fn().mockResolvedValue(null) },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { GUARD_VERDICT_KEYS } from "@/lib/pii";
import { withCipher } from "@/test/fixtures";
import { ORG_A, params, tenantRequest } from "@/test/tenant";
import { GET as lookup } from "./access/lookup/route";
import { GET as listVehicles } from "./vehicles/route";

const SECRET_VALUES = ["juana.perez@test.cl", "CRED-7781", "12.345.678-5", "Juana Pérez Soto"];

const vehicle = {
  ...withCipher({ id: "8c7d6e5f-4a3b-4c2d-9e1f-0a9b8c7d6e5f", organizationId: ORG_A, plate: "AB1234" }),
  ownerId: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
  authorized: true,
  make: "Toyota",
  model: "Yaris",
  color: "Rojo",
  currentBlockId: "02d32562-c399-4deb-80ff-95d69b636815",
  currentBlock: { id: "02d32562-c399-4deb-80ff-95d69b636815", name: "A", capacity: 10, organizationId: ORG_A },
  owner: {
    id: "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d",
    name: "Juana Pérez Soto",
    email: "juana.perez@test.cl",
    rut: "12.345.678-5",
    memberships: [{ role: "USER", credentialId: "CRED-7781", active: true }],
  },
};

function assertGuardSafe(verdict: Record<string, unknown>) {
  for (const k of Object.keys(verdict)) expect(GUARD_VERDICT_KEYS).toContain(k);
  const text = JSON.stringify(verdict);
  for (const v of SECRET_VALUES) expect(text).not.toContain(v);
  expect(verdict.nombreApellido).toBe("Juana P.");
  expect(verdict.patente).toBe("AB1234");
}

describe("allowlist de caseta (RQ-03)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(vehicle as never);
    vi.mocked(prisma.vehicle.findFirst).mockResolvedValue(vehicle as never);
    vi.mocked(prisma.vehicle.findMany).mockResolvedValue([vehicle] as never);
    vi.mocked(prisma.membership.findUnique).mockResolvedValue({ userId: vehicle.ownerId } as never);
  });

  for (const query of ["plate=AB1234", "uid=CRED-7781"]) {
    it(`GET /api/access/lookup?${query.split("=")[0]}: solo el veredicto`, async () => {
      const body = await (await lookup(await tenantRequest(`/api/access/lookup?${query}`, { role: "GUARD" }), params({}))).json();
      expect(Object.keys(body)).toEqual(["verdict"]);
      assertGuardSafe(body.verdict);
    });
  }

  for (const query of ["inside=true", "q=AB1234", "credential=CRED-7781"]) {
    it(`GET /api/vehicles?${query}: lista de veredictos`, async () => {
      const body = await (await listVehicles(await tenantRequest(`/api/vehicles?${query}`, { role: "GUARD" }), params({}))).json();
      expect(Object.keys(body)).toEqual(["vehicles"]);
      body.vehicles.forEach(assertGuardSafe);
    });
  }

  it("el guardia no puede buscar por nombre ni correo", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue(null);
    const body = await (await listVehicles(await tenantRequest("/api/vehicles?q=Juana", { role: "GUARD" }), params({}))).json();
    expect(body.vehicles).toEqual([]);
    expect(prisma.vehicle.findMany).not.toHaveBeenCalled();
  });

  it("el guardia no lista todos los vehículos registrados sin una búsqueda exacta", async () => {
    const res = await listVehicles(await tenantRequest("/api/vehicles", { role: "GUARD" }), params({}));
    expect(res.status).toBe(400);
  });

  it("el ADMIN sí recibe los datos completos para gestionar la organización", async () => {
    const body = await (await lookup(await tenantRequest("/api/access/lookup?plate=AB1234", { role: "ADMIN" }), params({}))).json();
    expect(body.admin).toMatchObject({ plate: "AB1234", owner: { email: "juana.perez@test.cl", credentialId: "CRED-7781" }, openInfractions: 3 });
  });
});
