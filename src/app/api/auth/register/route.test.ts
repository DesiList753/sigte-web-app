import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ set: vi.fn(), get: vi.fn(), delete: vi.fn() }),
}));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      organization: { findUnique: vi.fn() },
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: "9b45b481-b6f3-4d01-8149-4e33c3d877e2", email: data.email, name: data.name })
        ),
        update: vi.fn().mockImplementation(({ where }) =>
          Promise.resolve({ id: where.id, email: "persona@test.cl", name: "Persona" })
        ),
      },
      membership: {
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([{ userId: "1806ef2b-fe38-460e-85e3-7dd0c2aa14eb" }]),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({}),
        update: vi.fn().mockResolvedValue({}),
      },
      notification: { createMany: vi.fn().mockResolvedValue({ count: 1 }) },
    }),
  };
});

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { verifyToken } from "@/lib/jwt";
import { POST } from "./route";
import { rutIndexFor } from "@/lib/pii";
import { anonCookie } from "@/test/tenant";

const ORG = {
  id: "1880a14e-add6-4978-8853-156bf346bda4",
  displayName: "Org A",
  status: "ACTIVE",
  joinPolicy: "OPEN",
  credentialsEnabled: true,
  registrationForm: "ACADEMIC",
  allowedEmailDomains: [] as string[],
  plan: { name: "Organizacional", features: ["QR", "CREDENTIALS"], maxUsers: null, maxGuards: null, maxBlocks: null, maxVehicles: null },
};

const basic = {
  organizationSlug: "org-a-slug",
  name: "Conductor Prueba",
  email: "conductor@test.cl",
  password: "segura123",
  phone: "+56 9 3333 4444",
};

const student = {
  userType: "STUDENT",
  organizationSlug: "org-a-slug",
  name: "Alumna Prueba",
  email: "alumna@test.cl",
  password: "segura123",
  phone: "+56 9 1111 2222",
  rut: "12.345.678-5",
  academicDepartment: "Informática",
  career: "Ingeniería",
};

function request(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/auth/register", {
    method: "POST",
    headers: { cookie: anonCookie(), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function existingPerson(overrides: Record<string, unknown> = {}) {
  return {
    id: "1185bc8e-750c-4561-86bc-b2da85fe00db",
    passwordHash: await hashPassword(student.password),
    platformAdmin: false,
    rutIndex: null,
    memberships: [],
    ...overrides,
  };
}

function withExisting(person: Record<string, unknown>) {
  vi.mocked(prisma.user.findUnique).mockImplementation((async (args: { where: { email?: string } }) =>
    args.where.email ? person : null) as never);
}

describe("POST /api/auth/register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.organization.findUnique).mockResolvedValue(ORG as never);
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
  });

  it("crea a la persona y su membresía en la organización del slug aunque el envío diga otra", async () => {
    const res = await POST(request({ ...student, organizationId: "d087736a-ff3b-443e-8f72-6f1f2d12d25d" }));
    expect(res.status).toBe(200);
    expect(prisma.organization.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: "org-a-slug" } })
    );
    expect(prisma.user.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ email: "alumna@test.cl", rutCipher: expect.stringMatching(/^v1:/), rutIndex: rutIndexFor("12.345.678-5"), lastOrganizationId: "1880a14e-add6-4978-8853-156bf346bda4" }),
      select: expect.any(Object),
    });
    expect(prisma.membership.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "9b45b481-b6f3-4d01-8149-4e33c3d877e2", organizationId: "1880a14e-add6-4978-8853-156bf346bda4", role: "USER", career: "Ingeniería" }),
    });
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: "1880a14e-add6-4978-8853-156bf346bda4", action: "CREATE", entity: "USER", actorId: "9b45b481-b6f3-4d01-8149-4e33c3d877e2" }),
    });
  });

  it("busca el RUT repetido en todo el sistema, porque es de la persona", async () => {
    await POST(request(student));
    // Fase 5: el RUT se busca por índice ciego, nunca en claro.
    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { rutIndex: rutIndexFor("12.345.678-5") }, select: { id: true } });
  });

  it("responde 404 si el slug no existe", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue(null);
    const res = await POST(request(student));
    expect(res.status).toBe(404);
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("no permite registrarse en una organización suspendida", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ ...ORG, status: "SUSPENDED" } as never);
    const res = await POST(request(student));
    expect(res.status).toBe(403);
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("no permite registrarse si la organización cerró el registro", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ ...ORG, joinPolicy: "INVITE_ONLY" } as never);
    const res = await POST(request(student));
    expect(res.status).toBe(403);
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("con aprobación deja la solicitud pendiente, avisa a la administración y no abre la organización", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({
      ...ORG,
      joinPolicy: "APPROVAL",
      plan: { ...ORG.plan, maxUsers: 0 },
    } as never);
    const res = await POST(request(student));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ pending: true, organizationId: null, home: "/cuenta" });
    expect(prisma.membership.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ organizationId: "1880a14e-add6-4978-8853-156bf346bda4", role: "USER", status: "PENDING", active: false }),
    });
    expect(prisma.membership.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: "1880a14e-add6-4978-8853-156bf346bda4", role: "ADMIN", active: true, status: "ACTIVE" } })
    );
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ organizationId: "1880a14e-add6-4978-8853-156bf346bda4", userId: "1806ef2b-fe38-460e-85e3-7dd0c2aa14eb" })],
    });
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    const created = vi.mocked(prisma.user.create).mock.calls[0][0] as { data: Record<string, unknown> };
    expect(created.data.lastOrganizationId).toBeUndefined();
    const [, token] = vi.mocked((await cookies()).set).mock.calls[0];
    expect(await verifyToken(token as string)).toMatchObject({ sub: "9b45b481-b6f3-4d01-8149-4e33c3d877e2", organizationId: null });
  });

  it("no registra si la organización llegó al tope de usuarios de su plan", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ ...ORG, plan: { ...ORG.plan, maxUsers: 2 } } as never);
    vi.mocked(prisma.membership.count).mockResolvedValueOnce(2);
    const res = await POST(request(student));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("PLAN_LIMIT");
    expect(body.error).toMatch(/máximo de usuarios/);
    expect(prisma.membership.count).toHaveBeenCalledWith({
      where: { organizationId: "1880a14e-add6-4978-8853-156bf346bda4", active: true, status: "ACTIVE", role: { in: ["USER", "ADMIN"] } },
    });
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("exige un correo de los dominios permitidos", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ ...ORG, allowedEmailDomains: ["organizacion.cl"] } as never);
    const rejected = await POST(request(student));
    expect(rejected.status).toBe(400);
    const accepted = await POST(request({ ...student, email: "alumna@alumnos.organizacion.cl" }));
    expect(accepted.status).toBe(200);
  });

  it("con el formulario básico pide solo nombre, correo, teléfono y contraseña", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ ...ORG, registrationForm: "BASIC" } as never);
    const res = await POST(request(basic));
    expect(res.status).toBe(200);
    expect(prisma.membership.create).toHaveBeenCalledWith({
      data: { userId: "9b45b481-b6f3-4d01-8149-4e33c3d877e2", organizationId: "1880a14e-add6-4978-8853-156bf346bda4", role: "USER", status: "ACTIVE", active: true },
    });
  });

  it("con el formulario básico no guarda datos académicos aunque vengan en el envío", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ ...ORG, registrationForm: "BASIC" } as never);
    await POST(request({ ...student, organizationId: "d087736a-ff3b-443e-8f72-6f1f2d12d25d", credentialId: "CRED-1" }));
    const user = vi.mocked(prisma.user.create).mock.calls[0][0] as { data: Record<string, unknown> };
    const member = vi.mocked(prisma.membership.create).mock.calls[0][0] as { data: Record<string, unknown> };
    expect(user.data.rutCipher).toBeUndefined();
    expect(user.data.rutIndex).toBeUndefined();
    expect(member.data).toEqual({ userId: "9b45b481-b6f3-4d01-8149-4e33c3d877e2", organizationId: "1880a14e-add6-4978-8853-156bf346bda4", role: "USER", status: "ACTIVE", active: true });
  });

  it("guarda la credencial solo si la organización usa credenciales", async () => {
    await POST(request({ ...student, credentialId: "CRED-1" }));
    expect(prisma.membership.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ credentialId: "CRED-1" }),
    });
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ ...ORG, credentialsEnabled: false } as never);
    await POST(request({ ...student, credentialId: "CRED-1" }));
    expect(prisma.membership.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ credentialId: null }),
    });
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({
      ...ORG,
      plan: { ...ORG.plan, features: ["QR"] },
    } as never);
    await POST(request({ ...student, credentialId: "CRED-1" }));
    expect(prisma.membership.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ credentialId: null }),
    });
  });

  it("una cuenta nueva necesita una contraseña de al menos 8 caracteres", async () => {
    const res = await POST(request({ ...student, password: "corta1" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/8 caracteres/);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("con el formulario académico exige el tipo de usuario", async () => {
    const res = await POST(request(basic));
    expect(res.status).toBe(400);
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("revisa el estado de la organización antes de validar el formulario", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ ...ORG, status: "SUSPENDED" } as never);
    const res = await POST(request({ organizationSlug: "org-a-slug" }));
    expect(res.status).toBe(403);
  });
});

describe("POST /api/auth/register con una cuenta que ya existe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.organization.findUnique).mockResolvedValue(ORG as never);
  });

  it("la persona se une a otra organización con su contraseña actual", async () => {
    withExisting(await existingPerson());
    const res = await POST(request(student));
    expect(res.status).toBe(200);
    expect((await res.json()).joined).toBe(true);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(prisma.membership.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: "1185bc8e-750c-4561-86bc-b2da85fe00db", organizationId: "1880a14e-add6-4978-8853-156bf346bda4", role: "USER" }),
    });
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "1185bc8e-750c-4561-86bc-b2da85fe00db" },
        data: expect.objectContaining({ lastOrganizationId: "1880a14e-add6-4978-8853-156bf346bda4", rutIndex: rutIndexFor("12.345.678-5") }),
      })
    );
    const [, token] = vi.mocked((await cookies()).set).mock.calls[0];
    expect(await verifyToken(token as string)).toMatchObject({ sub: "1185bc8e-750c-4561-86bc-b2da85fe00db", organizationId: "1880a14e-add6-4978-8853-156bf346bda4" });
  });

  it("con una contraseña distinta no se une", async () => {
    withExisting(await existingPerson());
    const res = await POST(request({ ...student, password: "otra-clave-123" }));
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe("ACCOUNT_EXISTS");
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("no se une dos veces a la misma organización", async () => {
    withExisting(await existingPerson({ memberships: [{ id: "e2af390c-8358-412e-8f9f-6a27d4d65498", status: "ACTIVE" }] }));
    const res = await POST(request(student));
    expect(res.status).toBe(409);
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("no repite una solicitud que sigue pendiente", async () => {
    withExisting(await existingPerson({ memberships: [{ id: "35531548-e3e1-5e0d-ac17-ca45c398f9fc", status: "PENDING" }] }));
    const res = await POST(request(student));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/solicitud/);
    expect(prisma.membership.update).not.toHaveBeenCalled();
  });

  it("tras un rechazo vuelve a solicitar sobre la misma membresía", async () => {
    vi.mocked(prisma.organization.findUnique).mockResolvedValue({ ...ORG, joinPolicy: "APPROVAL" } as never);
    withExisting(await existingPerson({ memberships: [{ id: "35531548-e3e1-5e0d-ac17-ca45c398f9fc", status: "REJECTED" }] }));
    const res = await POST(request(student));
    expect(res.status).toBe(200);
    expect(prisma.membership.create).not.toHaveBeenCalled();
    expect(prisma.membership.update).toHaveBeenCalledWith({
      where: { id: "35531548-e3e1-5e0d-ac17-ca45c398f9fc" },
      data: expect.objectContaining({ status: "PENDING", active: false, career: "Ingeniería" }),
    });
  });

  it("el RUT tiene que coincidir con el de su cuenta", async () => {
    withExisting(await existingPerson({ rutIndex: rutIndexFor("11.111.111-1") }));
    const res = await POST(request(student));
    expect(res.status).toBe(409);
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });

  it("puede unirse aunque su contraseña sea anterior a la regla de 8 caracteres", async () => {
    withExisting({ ...(await existingPerson()), passwordHash: await hashPassword("user123") });
    const res = await POST(request({ ...student, password: "user123" }));
    expect(res.status).toBe(200);
    expect(prisma.membership.create).toHaveBeenCalled();
  });

  it("la cuenta de VanillaSoft no se une a organizaciones", async () => {
    withExisting(await existingPerson({ platformAdmin: true }));
    const res = await POST(request(student));
    expect(res.status).toBe(409);
    expect(prisma.membership.create).not.toHaveBeenCalled();
  });
});
