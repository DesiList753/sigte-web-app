import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ set: vi.fn(), get: vi.fn(), delete: vi.fn() }),
}));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
    organization: { findUnique: vi.fn(), create: vi.fn() },
    parkingBlock: { create: vi.fn() },
    user: { findUnique: vi.fn(), create: vi.fn() },
    plan: { findUnique: vi.fn() },
    auditLog: { createMany: vi.fn() },
    $transaction: vi.fn(),
  }),
  };
});

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { COOKIE_NAME, verifyToken } from "@/lib/jwt";
import { POST } from "./route";
import { anonCookie } from "@/test/tenant";

const tx = {
  organization: { create: vi.fn() },
  parkingBlock: { create: vi.fn() },
  user: { create: vi.fn() },
  auditLog: { create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: "5b1d3c6e-2a4f-4e8b-9c7d-1f0e3a2b4c5d", createdAt: new Date(0), ...data })) },
  securityAuditLog: { findFirst: vi.fn().mockResolvedValue(null), createMany: vi.fn() },
  $executeRaw: vi.fn(),
};

const form = {
  organizationName: "Clínica Los Andes",
  slug: "clinica-los-andes",
  name: "Ana Pérez",
  email: "Ana@Clinica.cl",
  password: "segura123",
  website: "",
};

function request(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/auth/signup", {
    method: "POST",
    headers: { cookie: anonCookie(), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function cookieSet() {
  return vi.mocked((await cookies()).set);
}

describe("POST /api/auth/signup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.organization.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.plan.findUnique).mockResolvedValue({ id: "83202865-f672-4679-8b64-4ed4ab81b9df", code: "gratis" } as never);
    vi.mocked(prisma.$transaction).mockImplementation(((fn: (client: typeof tx) => unknown) => fn(tx)) as never);
    tx.organization.create.mockImplementation(({ data }) => Promise.resolve({ id: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", ...data }));
    tx.parkingBlock.create.mockResolvedValue({ id: "39079ba4-77fb-4feb-8fe7-f4b1a48c2051" });
    tx.user.create.mockImplementation(({ data }) => Promise.resolve({ id: "530d8815-6f1d-4ce6-8e33-f2802479cb6c", ...data }));
  });

  it("crea la organización, su bloque por defecto y su administrador en una sola transacción", async () => {
    const res = await POST(request(form));
    expect(res.status).toBe(201);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.organization.create).toHaveBeenCalledWith({
      data: {
        name: "Clínica Los Andes",
        displayName: "Clínica Los Andes",
        slug: "clinica-los-andes",
        planId: "83202865-f672-4679-8b64-4ed4ab81b9df",
      },
    });
    expect(tx.parkingBlock.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1",
        name: "No definido",
        defaultOf: { connect: { id: "42379b9b-0336-4b85-8f74-c1303b5ff4c1" } },
      }),
    });
    expect(tx.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ email: "ana@clinica.cl", lastOrganizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", memberships: { create: { organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", role: "ADMIN" } } }),
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", entity: "ORGANIZATION", action: "CREATE", actorId: "530d8815-6f1d-4ce6-8e33-f2802479cb6c" }) });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", entity: "USER", action: "CREATE", actorId: "530d8815-6f1d-4ce6-8e33-f2802479cb6c" }) });
    expect(prisma.organization.create).not.toHaveBeenCalled();
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect((await res.json()).home).toBe("/admin");
    const [name, token] = (await cookieSet()).mock.calls[0];
    expect(name).toBe(COOKIE_NAME);
    expect(await verifyToken(token as string)).toMatchObject({
      sub: "530d8815-6f1d-4ce6-8e33-f2802479cb6c",
      role: "ADMIN",
      organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1",
    });
  });

  it("si falla una parte del alta no responde éxito ni abre sesión", async () => {
    tx.user.create.mockRejectedValueOnce(new Error("fallo en la base"));
    await expect(POST(request(form))).rejects.toThrow("fallo en la base");
    expect(tx.auditLog.create).not.toHaveBeenCalled();
    expect(await cookieSet()).not.toHaveBeenCalled();
  });

  it("responde 409 si el enlace ya está en uso", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ id: "1880a14e-add6-4978-8853-156bf346bda4" } as never);
    const res = await POST(request(form));
    expect(res.status).toBe(409);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("responde 409 si el correo ya tiene cuenta", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "a6048cbd-ca02-4cd4-8376-1171122c6735" } as never);
    const res = await POST(request(form));
    expect(res.status).toBe(409);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("responde 409 si otra alta tomó el mismo enlace al mismo tiempo", async () => {
    vi.mocked(prisma.$transaction).mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" })
    );
    const res = await POST(request(form));
    expect(res.status).toBe(409);
    expect(await cookieSet()).not.toHaveBeenCalled();
  });

  it("ignora el plan, el rol y la organización que vengan en el envío", async () => {
    await POST(
      request({ ...form, planId: "66d80e07-ad58-4b49-85d6-4baa40330dc3", organizationId: "d087736a-ff3b-443e-8f72-6f1f2d12d25d", role: "SUPER_ADMIN", status: "SUSPENDED" })
    );
    expect(prisma.plan.findUnique).toHaveBeenCalledWith({ where: { code: "gratis" }, select: { id: true, code: true } });
    expect(tx.organization.create).toHaveBeenCalledWith({
      data: expect.not.objectContaining({ status: expect.anything() }),
    });
    expect(tx.organization.create).toHaveBeenCalledWith({ data: expect.objectContaining({ planId: "83202865-f672-4679-8b64-4ed4ab81b9df" }) });
    expect(tx.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ memberships: { create: { organizationId: "42379b9b-0336-4b85-8f74-c1303b5ff4c1", role: "ADMIN" } } }),
    });
  });

  it("descarta el envío si el campo oculto viene lleno", async () => {
    const res = await POST(request({ ...form, website: "https://spam.example" }));
    expect(res.status).toBe(400);
    expect(prisma.organization.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rechaza un enlace con mayúsculas o espacios", async () => {
    const res = await POST(request({ ...form, slug: "Clinica Los Andes" }));
    expect(res.status).toBe(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("incrementa el contador de sesión para exigir CAPTCHA ante altas repetidas", async () => {
    await POST(request(form));
    expect(prisma.securityEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "AUTH_FAILURE", detail: expect.objectContaining({ reason: "ORG_SIGNUP" }) }),
    });
  });
});
