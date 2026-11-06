import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/usage", () => ({
  usageByOrganization: vi.fn().mockResolvedValue({
    get: (id: string) => ({ users: id === "1880a14e-add6-4978-8853-156bf346bda4" ? 5 : 0, guards: 1, admins: 1, blocks: 2, vehicles: 3, accessesThisMonth: 40 }),
  }),
}));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      organization: {
        findMany: vi.fn().mockResolvedValue([{ id: "1880a14e-add6-4978-8853-156bf346bda4", slug: "a", displayName: "A" }]),
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", ...data })),
      },
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id: "530d8815-6f1d-4ce6-8e33-f2802479cb6c", ...data })),
      },
      plan: { findUnique: vi.fn().mockResolvedValue({ id: "83202865-f672-4679-8b64-4ed4ab81b9df", code: "basico" }) },
      parkingBlock: { create: vi.fn().mockResolvedValue({ id: "39079ba4-77fb-4feb-8fe7-f4b1a48c2051" }) },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET, POST } from "./route";
import { params, platformRequest, tenantRequest } from "@/test/tenant";

const body = {
  name: "Clínica Ejemplo",
  displayName: "Clínica",
  slug: "clinica",
  planId: "83202865-f672-4679-8b64-4ed4ab81b9df",
  admin: { name: "Ana Admin", email: "Ana@Clinica.cl", password: "segura1234" },
};

async function create(payload: Record<string, unknown> = body) {
  return POST(await platformRequest("/api/platform/organizations", { method: "POST", body: payload }), params({}));
}

describe("GET /api/platform/organizations", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lista las organizaciones con su uso", async () => {
    const res = await GET(await platformRequest("/api/platform/organizations"), params({}));
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.organizations[0].usage.users).toBe(5);
  });

  it("rechaza al ADMIN de una organización", async () => {
    const res = await GET(await tenantRequest("/api/platform/organizations", { role: "ADMIN" }), params({}));
    expect(res.status).toBe(403);
    expect(prisma.organization.findMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/platform/organizations", () => {
  beforeEach(() => vi.clearAllMocks());

  it("crea la organización, su bloque por defecto y su primer admin, con auditoría", async () => {
    const res = await create();
    expect(res.status).toBe(201);
    expect(prisma.$transaction).toHaveBeenCalled();
    expect(prisma.organization.create).toHaveBeenCalledWith({
      data: { name: "Clínica Ejemplo", displayName: "Clínica", slug: "clinica", planId: "83202865-f672-4679-8b64-4ed4ab81b9df" },
    });
    expect(prisma.parkingBlock.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", name: "No definido", defaultOf: { connect: { id: "42379b9b-0336-4b85-8f74-c1303b5ff4c1" } } }),
    });
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ email: "ana@clinica.cl", memberships: { create: { organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", role: "ADMIN" } } }),
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", action: "CREATE", entity: "ORGANIZATION", actorId: "63a9f0ea-7bb9-4050-896b-649e85481845" }) });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", action: "CREATE", entity: "USER", entityId: "530d8815-6f1d-4ce6-8e33-f2802479cb6c" }) });
  });

  it("rechaza un slug repetido", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValueOnce({ id: "a0321a3d-9d25-41c1-8066-d7f490c2cbd7" } as never);
    const res = await create();
    expect(res.status).toBe(409);
    expect(prisma.organization.create).not.toHaveBeenCalled();
  });

  it("rechaza un correo de administrador ya registrado", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({ id: "6e432137-7823-43c9-810a-7312f0b96670" } as never);
    const res = await create();
    expect(res.status).toBe(409);
    expect(prisma.organization.create).not.toHaveBeenCalled();
  });

  it("rechaza un slug con formato inválido", async () => {
    const res = await create({ ...body, slug: "Con Espacios" });
    expect(res.status).toBe(400);
  });

  it("un ADMIN de organización no puede crear organizaciones", async () => {
    const res = await POST(
      await tenantRequest("/api/platform/organizations", { role: "ADMIN" }, { method: "POST", body }),
      params({})
    );
    expect(res.status).toBe(403);
    expect(prisma.organization.create).not.toHaveBeenCalled();
  });
});
