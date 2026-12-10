import { describe, expect, it, vi, beforeEach } from "vitest";
import { signQrToken } from "@/lib/qr";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      usedNonce: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn() },
    vehicle: { findUnique: vi.fn(), findFirst: vi.fn() },
    membership: { findUnique: vi.fn() },
    infraction: { count: vi.fn().mockResolvedValue(0) },
  }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET } from "./route";
import { ORG_A, ORG_B, onlyInOrg, params, tenantRequest } from "@/test/tenant";
import { withCipher } from "@/test/fixtures";
import { plateWhere } from "@/lib/pii";

const vehicleB = withCipher({ id: "e2ffbe0e-d97a-4306-89a2-432649482f6e", plate: "BB1111", ownerId: "2549140f-3853-4bd8-8593-0f68ab627390", organizationId: ORG_B });

async function lookup(query: string, role: "GUARD" | "USER" = "GUARD") {
  return GET(await tenantRequest(`/api/access/lookup?${query}`, { role }), params({}));
}

describe("GET /api/access/lookup", () => {
  beforeEach(() => vi.clearAllMocks());

  it("busca la patente dentro de la organización de la sesión", async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(null);
    await lookup("plate=bb1111");
    expect(prisma.vehicle.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: plateWhere(ORG_A, "BB1111") })
    );
  });

  it("no devuelve el vehículo de otra organización al escanear su QR (el token lleva la organización)", async () => {
    vi.mocked(prisma.vehicle.findFirst).mockImplementation(onlyInOrg(ORG_B, vehicleB));
    const { token } = await signQrToken({ vehicleId: vehicleB.id, organizationId: ORG_B, issuedBy: vehicleB.ownerId });
    const body = await (await lookup(`qr=${encodeURIComponent(token)}`)).json();
    expect(body.verdict).toBeNull();
    expect(body.qrError).toBe("invalido");
    expect(prisma.vehicle.findFirst).not.toHaveBeenCalled();
  });

  it("informa un QR ya usado sin consumirlo (la consulta no escribe)", async () => {
    vi.mocked(prisma.usedNonce.findUnique).mockResolvedValueOnce({ id: "x" } as never);
    const { token } = await signQrToken({ vehicleId: vehicleB.id, organizationId: ORG_A, issuedBy: vehicleB.ownerId });
    const body = await (await lookup(`qr=${encodeURIComponent(token)}`)).json();
    expect(body.qrError).toBe("usado");
    expect(prisma.usedNonce.create).not.toHaveBeenCalled();
  });

  it("no busca por QR si el plan no incluye QR", async () => {
    const req = await tenantRequest("/api/access/lookup?qr=x", { role: "GUARD", plan: { name: "Sin QR", features: [] } });
    const res = await GET(req, params({}));
    expect(res.status).toBe(403);
    expect(prisma.vehicle.findFirst).not.toHaveBeenCalled();
  });

  it("sin infracciones en el plan no cuenta infracciones abiertas", async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(withCipher({
      id: "89259b21-7e60-45a7-85df-2da67036b196",
      organizationId: ORG_A,
      plate: "AA1111",
      owner: { id: "0e3b8bea-16b1-4990-8056-99d61a79108e", name: "Dueña", email: "d@test.cl", memberships: [] },
    }) as never);
    const req = await tenantRequest("/api/access/lookup?plate=AA1111", {
      role: "ADMIN",
      plan: { name: "Básico", features: ["QR"] },
    });
    const body = await (await GET(req, params({}))).json();
    expect(body.admin.openInfractions).toBe(0);
    expect(prisma.infraction.count).not.toHaveBeenCalled();
  });

  it("busca la credencial dentro de la organización de la sesión", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue(null);
    await lookup("uid=USR-0001");
    expect(prisma.membership.findUnique).toHaveBeenCalledWith({
      where: { organizationId_credentialId: { organizationId: ORG_A, credentialId: "USR-0001" } },
      select: { id: true, userId: true },
    });
  });

  it("no busca por credencial si la organización no usa credenciales", async () => {
    const off = await GET(
      await tenantRequest("/api/access/lookup?uid=USR-0001", { role: "GUARD", credentials: false }),
      params({})
    );
    expect(off.status).toBe(403);
    expect((await off.json()).code).toBe("CREDENTIALS_OFF");
    const noPlan = await GET(
      await tenantRequest("/api/access/lookup?uid=USR-0001", { role: "GUARD", plan: { name: "Pro", features: ["QR"] } }),
      params({})
    );
    expect(noPlan.status).toBe(403);
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();
  });

  it("al ADMIN le muestra la credencial y el rol del dueño solo en esta organización", async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(withCipher({
      id: "89259b21-7e60-45a7-85df-2da67036b196",
      organizationId: ORG_A,
      plate: "AA1111",
      owner: { id: "0e3b8bea-16b1-4990-8056-99d61a79108e", name: "Dueña", email: "d@test.cl", memberships: [{ role: "USER", credentialId: "C-A" }] },
    }) as never);
    const body = await (await GET(await tenantRequest("/api/access/lookup?plate=AA1111", { role: "ADMIN" }), params({}))).json();
    expect(body.admin.owner).toEqual({ id: "0e3b8bea-16b1-4990-8056-99d61a79108e", name: "Dueña", email: "d@test.cl", role: "USER", credentialId: "C-A" });
    const args = vi.mocked(prisma.vehicle.findUnique).mock.calls[0][0] as {
      include: { owner: { select: { memberships: { where: unknown } } } };
    };
    expect(args.include.owner.select.memberships.where).toEqual({ organizationId: ORG_A });
    expect(prisma.securityEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        type: "PII_VIEW",
        severity: "HIGH",
        organizationId: ORG_A,
        detail: { targetVehicleId: "89259b21-7e60-45a7-85df-2da67036b196", targetUserId: "0e3b8bea-16b1-4990-8056-99d61a79108e" },
      }),
    });
    expect(prisma.securityAuditLog.createMany).toHaveBeenCalled();
  });

  it("al GUARD no le entrega datos completos ni registra PII_VIEW", async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(withCipher({
      id: "89259b21-7e60-45a7-85df-2da67036b196",
      organizationId: ORG_A,
      plate: "AA1111",
      owner: { id: "0e3b8bea-16b1-4990-8056-99d61a79108e", name: "Dueña", email: "d@test.cl", memberships: [{ role: "USER", credentialId: "C-A" }] },
    }) as never);
    const body = await (await lookup("plate=AA1111", "GUARD")).json();
    expect(body.admin).toBeUndefined();
    expect(prisma.securityEvent.create).not.toHaveBeenCalled();
  });

  it("al ADMIN con view=guard le entrega solo el veredicto minimizado y no registra PII_VIEW", async () => {
    vi.mocked(prisma.vehicle.findUnique).mockResolvedValue(withCipher({
      id: "89259b21-7e60-45a7-85df-2da67036b196",
      organizationId: ORG_A,
      plate: "AA1111",
      owner: { id: "0e3b8bea-16b1-4990-8056-99d61a79108e", name: "Dueña", email: "d@test.cl", memberships: [{ role: "USER", credentialId: "C-A" }] },
    }) as never);
    const res = await GET(await tenantRequest("/api/access/lookup?plate=AA1111&view=guard", { role: "ADMIN" }), params({}));
    const body = await res.json();
    expect(body.verdict).toBeTruthy();
    expect(body.admin).toBeUndefined();
    expect(prisma.securityEvent.create).not.toHaveBeenCalled();
  });

  it("rechaza a un USER", async () => {
    const res = await lookup("plate=BB1111", "USER");
    expect(res.status).toBe(403);
  });
});
