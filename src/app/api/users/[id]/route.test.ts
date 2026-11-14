import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      user: { delete: vi.fn() },
      membership: {
        findUnique: vi.fn(),
        count: vi.fn().mockResolvedValue(1),
        update: vi.fn().mockResolvedValue({
          role: "GUARD",
          active: true,
          credentialId: null,
          user: { id: "d1074e9b-2105-49fa-8612-e6a56ad96d8e", email: "target@test.cl", name: "Target" },
        }),
        delete: vi.fn().mockResolvedValue({ id: "e2af390c-8358-412e-8f9f-6a27d4d65498" }),
      },
      vehicle: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }), updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
      notification: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) },
      infraction: { count: vi.fn().mockResolvedValue(0) },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { DELETE, PATCH } from "./route";
import { ORG_A, ORG_B, auditedIn, onlyMemberOf, params, tenantRequest } from "@/test/tenant";

const target = { id: "e2af390c-8358-412e-8f9f-6a27d4d65498", role: "USER", active: true, credentialId: null, user: { email: "target@test.cl" } };

async function callPatch(
  role: "USER" | "GUARD" | "ADMIN",
  sub: string,
  body: Record<string, unknown>,
  organizationId = ORG_A
) {
  const req = await tenantRequest("/api/users/d1074e9b-2105-49fa-8612-e6a56ad96d8e", { role, sub, organizationId }, { method: "PATCH", body });
  return PATCH(req, params({ id: "d1074e9b-2105-49fa-8612-e6a56ad96d8e" }));
}

async function callDelete(sub: string, targetId: string, organizationId = ORG_A) {
  const req = await tenantRequest(`/api/users/${targetId}`, { role: "ADMIN", sub, organizationId }, { method: "DELETE" });
  return DELETE(req, params({ id: targetId }));
}

describe("PATCH /api/users/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.membership.findUnique).mockImplementation(onlyMemberOf(ORG_A, target));
  });

  it("permite a un ADMIN cambiar el rol de otra persona en su organización", async () => {
    const res = await callPatch("ADMIN", "f6a3266e-ad53-4628-8b1b-126064854c85", { role: "GUARD" });
    expect(res.status).toBe(200);
    expect(prisma.membership.update).toHaveBeenCalledWith({
      where: { id: "e2af390c-8358-412e-8f9f-6a27d4d65498" },
      data: { role: "GUARD" },
      select: expect.any(Object),
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
          organizationId: ORG_A,
          action: "ROLE_CHANGE",
          entity: "USER",
          entityId: "d1074e9b-2105-49fa-8612-e6a56ad96d8e",
          // Fase 5: el correo queda enmascarado en la auditoría.
          detail: { email: "t***@test.cl", from: "USER", to: "GUARD" },
        }) });
  });

  it("no registra auditoría si el rol no cambia", async () => {
    await callPatch("ADMIN", "f6a3266e-ad53-4628-8b1b-126064854c85", { role: "USER" });
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("no deja que una organización cambie el nombre de la persona", async () => {
    await callPatch("ADMIN", "f6a3266e-ad53-4628-8b1b-126064854c85", { name: "Otro nombre", role: "GUARD" });
    expect(prisma.membership.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { role: "GUARD" } })
    );
  });

  it("rechaza a un GUARD (no es ADMIN)", async () => {
    const res = await callPatch("GUARD", "guard-1", { role: "ADMIN" });
    expect(res.status).toBe(403);
    expect(prisma.membership.update).not.toHaveBeenCalled();
  });

  it("rechaza a un USER (no es ADMIN)", async () => {
    const res = await callPatch("USER", "d6d77053-92bc-4af6-8332-8bea8c4c6904", { role: "ADMIN" });
    expect(res.status).toBe(403);
    expect(prisma.membership.update).not.toHaveBeenCalled();
  });

  it("un ADMIN de otra organización no puede editar a la persona", async () => {
    const res = await callPatch("ADMIN", "admin-b", { role: "ADMIN" }, ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.membership.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId_organizationId: { userId: "d1074e9b-2105-49fa-8612-e6a56ad96d8e", organizationId: ORG_B }, status: "ACTIVE" } })
    );
    expect(prisma.membership.update).not.toHaveBeenCalled();
  });

  it("no permite dejar a la organización sin administradores activos", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue({ ...target, role: "ADMIN" } as never);
    vi.mocked(prisma.membership.count).mockResolvedValueOnce(0);
    const res = await callPatch("ADMIN", "d1074e9b-2105-49fa-8612-e6a56ad96d8e", { role: "USER" });
    expect(res.status).toBe(409);
    expect(prisma.membership.count).toHaveBeenCalledWith({
      where: { organizationId: ORG_A, role: "ADMIN", active: true, status: "ACTIVE", NOT: { userId: "d1074e9b-2105-49fa-8612-e6a56ad96d8e" } },
    });
    expect(prisma.membership.update).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/users/[id] con límites del plan", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.membership.findUnique).mockImplementation(onlyMemberOf(ORG_A, target));
  });

  async function patchWithPlan(body: Record<string, unknown>, plan: Record<string, unknown>) {
    const req = await tenantRequest(
      "/api/users/d1074e9b-2105-49fa-8612-e6a56ad96d8e",
      { role: "ADMIN", sub: "f6a3266e-ad53-4628-8b1b-126064854c85", plan },
      { method: "PATCH", body }
    );
    return PATCH(req, params({ id: "d1074e9b-2105-49fa-8612-e6a56ad96d8e" }));
  }

  it("no convierte en guardia si el plan llegó al tope de guardias", async () => {
    vi.mocked(prisma.membership.count).mockResolvedValueOnce(2);
    const res = await patchWithPlan({ role: "GUARD" }, { name: "Básico", maxGuards: 2 });
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("PLAN_LIMIT");
    expect(prisma.membership.update).not.toHaveBeenCalled();
  });

  it("reactivar a alguien también respeta el tope de usuarios", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue({ ...target, active: false } as never);
    vi.mocked(prisma.membership.count).mockResolvedValueOnce(5);
    const res = await patchWithPlan({ active: true }, { name: "Básico", maxUsers: 5 });
    expect(res.status).toBe(403);
    expect(prisma.membership.update).not.toHaveBeenCalled();
  });

  it("pasar de usuario a admin no ocupa un cupo nuevo", async () => {
    const res = await patchWithPlan({ role: "ADMIN" }, { name: "Básico", maxUsers: 1 });
    expect(res.status).toBe(200);
    expect(prisma.membership.count).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/users/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.membership.findUnique).mockImplementation(onlyMemberOf(ORG_A, target));
  });

  it("quita a la persona de la organización sin borrar su cuenta", async () => {
    const res = await callDelete("f6a3266e-ad53-4628-8b1b-126064854c85", "d1074e9b-2105-49fa-8612-e6a56ad96d8e");
    expect(res.status).toBe(200);
    expect(prisma.membership.delete).toHaveBeenCalledWith({ where: { id: "e2af390c-8358-412e-8f9f-6a27d4d65498" } });
    // Fase 2: los vehículos se archivan; su historial queda como evidencia.
    expect(prisma.vehicle.updateMany).toHaveBeenCalledWith({
      where: { ownerId: "d1074e9b-2105-49fa-8612-e6a56ad96d8e", organizationId: ORG_A, archivedAt: null },
      data: { archivedAt: expect.any(Date), authorized: false, currentBlockId: null, activePlateIndex: null },
    });
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({ where: { userId: "d1074e9b-2105-49fa-8612-e6a56ad96d8e", organizationId: ORG_A } });
    expect(prisma.user.delete).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).toHaveBeenCalledWith(auditedIn(ORG_A, "DELETE", "USER"));
  });

  it("un ADMIN no puede quitarse a sí mismo", async () => {
    const res = await callDelete("f6a3266e-ad53-4628-8b1b-126064854c85", "f6a3266e-ad53-4628-8b1b-126064854c85");
    expect(res.status).toBe(400);
    expect(prisma.membership.delete).not.toHaveBeenCalled();
  });

  it("un ADMIN de otra organización no puede quitar a la persona", async () => {
    const res = await callDelete("admin-b", "d1074e9b-2105-49fa-8612-e6a56ad96d8e", ORG_B);
    expect(res.status).toBe(404);
    expect(prisma.membership.delete).not.toHaveBeenCalled();
    expect(prisma.vehicle.updateMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("no quita a quien registró infracciones en esta organización y sugiere desactivarlo", async () => {
    vi.mocked(prisma.infraction.count).mockResolvedValueOnce(3);
    const res = await callDelete("f6a3266e-ad53-4628-8b1b-126064854c85", "d1074e9b-2105-49fa-8612-e6a56ad96d8e");
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/desact/i);
    expect(prisma.infraction.count).toHaveBeenCalledWith({ where: { guardId: "d1074e9b-2105-49fa-8612-e6a56ad96d8e", organizationId: ORG_A } });
    expect(prisma.membership.delete).not.toHaveBeenCalled();
  });
});
