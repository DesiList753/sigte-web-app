import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/usage", () => ({
  usageByOrganization: vi.fn().mockResolvedValue({
    get: () => ({ users: 0, guards: 0, admins: 1, blocks: 1, vehicles: 0, accessesThisMonth: 0 }),
  }),
}));

vi.mock("@/lib/plan", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/plan")>()),
  limitUsage: vi.fn().mockResolvedValue({
    users: { used: 1, max: 100 },
    guards: { used: 3, max: 2 },
    blocks: { used: 0, max: 3 },
    vehicles: { used: 0, max: 150 },
  }),
}));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      organization: {
        findUnique: vi.fn(),
        update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: "1880a14e-add6-4978-8853-156bf346bda4", ...data })),
      },
      plan: { findUnique: vi.fn().mockResolvedValue({ id: "2a15a2f5-3f6e-4987-87a3-c42804c2ee6b", code: "profesional" }) },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET, PATCH } from "./route";
import { params, platformRequest, tenantRequest } from "@/test/tenant";

const current = {
  id: "1880a14e-add6-4978-8853-156bf346bda4",
  slug: "1880a14e-add6-4978-8853-156bf346bda4",
  name: "Organización A",
  displayName: "A",
  status: "ACTIVE",
  planId: "83202865-f672-4679-8b64-4ed4ab81b9df",
  plan: { code: "basico" },
  logoUrl: null,
  brandColor: null,
  registrationForm: "BASIC",
  selfRegistration: true,
  allowedEmailDomains: [],
};

async function patch(body: Record<string, unknown>) {
  return PATCH(
    await platformRequest("/api/platform/organizations/1880a14e-add6-4978-8853-156bf346bda4", { method: "PATCH", body }),
    params({ id: "1880a14e-add6-4978-8853-156bf346bda4" })
  );
}

function auditActions() {
  const call = vi.mocked(prisma.auditLog.createMany).mock.calls[0]?.[0] as { data: { action: string }[] } | undefined;
  return call?.data.map((d) => d.action) ?? [];
}

describe("PATCH /api/platform/organizations/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.organization.findUnique).mockImplementation((async (args: { where: { id?: string } }) =>
      args.where.id === "1880a14e-add6-4978-8853-156bf346bda4" ? current : null) as never);
  });

  it("suspender deja un registro SUSPEND en la organización", async () => {
    const res = await patch({ status: "SUSPENDED" });
    expect(res.status).toBe(200);
    expect(prisma.organization.update).toHaveBeenCalledWith({ where: { id: "1880a14e-add6-4978-8853-156bf346bda4" }, data: { status: "SUSPENDED" } });
    expect(auditActions()).toEqual(["SUSPEND"]);
    expect(prisma.auditLog.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ organizationId: "1880a14e-add6-4978-8853-156bf346bda4", entity: "ORGANIZATION", actorId: "63a9f0ea-7bb9-4050-896b-649e85481845" })],
    });
  });

  it("reactivar deja un registro REACTIVATE", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValueOnce({ ...current, status: "SUSPENDED" } as never);
    await patch({ status: "ACTIVE" });
    expect(auditActions()).toEqual(["REACTIVATE"]);
  });

  it("cambiar el plan guarda el plan anterior y el nuevo", async () => {
    await patch({ planId: "2a15a2f5-3f6e-4987-87a3-c42804c2ee6b" });
    expect(prisma.organization.update).toHaveBeenCalledWith({ where: { id: "1880a14e-add6-4978-8853-156bf346bda4" }, data: { planId: "2a15a2f5-3f6e-4987-87a3-c42804c2ee6b" } });
    expect(prisma.auditLog.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ action: "PLAN_CHANGE", detail: { from: "basico", to: "profesional" } })],
    });
  });

  it("editar datos registra solo los campos que cambiaron", async () => {
    await patch({ displayName: "Nueva A", name: "Organización A", brandColor: "#123456" });
    expect(prisma.auditLog.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ action: "UPDATE", detail: { fields: ["displayName", "brandColor"] } })],
    });
  });

  it("sin cambios reales no escribe auditoría", async () => {
    await patch({ status: "ACTIVE", planId: "83202865-f672-4679-8b64-4ed4ab81b9df" });
    expect(prisma.auditLog.createMany).not.toHaveBeenCalled();
  });

  it("rechaza un color inválido", async () => {
    const res = await patch({ brandColor: "azul" });
    expect(res.status).toBe(400);
    expect(prisma.organization.update).not.toHaveBeenCalled();
  });

  it("responde 404 si la organización no existe", async () => {
    const res = await PATCH(
      await platformRequest("/api/platform/organizations/4101bef8-794f-4d98-8e95-dfb54850c68b", { method: "PATCH", body: { status: "SUSPENDED" } }),
      params({ id: "4101bef8-794f-4d98-8e95-dfb54850c68b" })
    );
    expect(res.status).toBe(404);
  });

  it("un ADMIN de organización no puede suspender organizaciones", async () => {
    const res = await PATCH(
      await tenantRequest("/api/platform/organizations/1880a14e-add6-4978-8853-156bf346bda4", { role: "ADMIN" }, { method: "PATCH", body: { status: "SUSPENDED" } }),
      params({ id: "1880a14e-add6-4978-8853-156bf346bda4" })
    );
    expect(res.status).toBe(403);
    expect(prisma.organization.update).not.toHaveBeenCalled();
  });
});

describe("GET /api/platform/organizations/[id]", () => {
  beforeEach(() => vi.clearAllMocks());

  it("responde 404 si la organización no existe", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValueOnce(null);
    const res = await GET(await platformRequest("/api/platform/organizations/4101bef8-794f-4d98-8e95-dfb54850c68b"), params({ id: "4101bef8-794f-4d98-8e95-dfb54850c68b" }));
    expect(res.status).toBe(404);
  });

  it("devuelve los administradores de la organización", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValueOnce({
      ...current,
      memberships: [{ active: true, createdAt: new Date(), user: { id: "1806ef2b-fe38-460e-85e3-7dd0c2aa14eb", name: "Admin A", email: "a@a.cl" } }],
    } as never);
    const res = await GET(await platformRequest("/api/platform/organizations/1880a14e-add6-4978-8853-156bf346bda4"), params({ id: "1880a14e-add6-4978-8853-156bf346bda4" }));
    const data = await res.json();
    expect(data.organization.admins).toHaveLength(1);
    expect(data.organization.admins[0]).toMatchObject({ id: "1806ef2b-fe38-460e-85e3-7dd0c2aa14eb", email: "a@a.cl", active: true });
    expect(data.organization.limits.guards).toEqual({ used: 3, max: 2 });
    expect(prisma.organization.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({ memberships: expect.objectContaining({ where: { role: "ADMIN" } }) }),
      })
    );
  });
});
