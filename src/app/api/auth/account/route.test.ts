import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ set: vi.fn(), get: vi.fn(), delete: vi.fn() }),
}));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      user: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockImplementation(({ data }) =>
          Promise.resolve({ id: "7d3e9a41-2b6c-4f8e-a1d5-9c0b3e6f2a84", email: data.email, name: data.name })
        ),
      },
      membership: { create: vi.fn() },
    }),
  };
});

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/auth";
import { verifyToken } from "@/lib/jwt";
import { POST } from "./route";
import { anonCookie } from "@/test/tenant";

const person = { name: "Conductora Prueba", email: "Conductora@Test.cl", password: "segura123", phone: "+56 9 1111 2222" };

function request(body: Record<string, unknown>) {
  return new NextRequest("http://localhost/api/auth/account", {
    method: "POST",
    headers: { cookie: anonCookie(), "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/account", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
  });

  it("crea la cuenta sin organización y abre una sesión sin organización", async () => {
    const res = await POST(request({ ...person, organizationId: "d087736a-ff3b-443e-8f72-6f1f2d12d25d", role: "ADMIN", platformAdmin: true }));
    expect(res.status).toBe(201);
    expect((await res.json()).home).toBe("/cuenta");
    const created = vi.mocked(prisma.user.create).mock.calls[0][0] as unknown as { data: Record<string, string> };
    expect(Object.keys(created.data).sort()).toEqual(["email", "name", "passwordHash", "phone"]);
    expect(created.data.email).toBe("conductora@test.cl");
    expect(await verifyPassword(person.password, created.data.passwordHash)).toBe(true);
    expect(prisma.membership.create).not.toHaveBeenCalled();
    const [, token] = vi.mocked((await cookies()).set).mock.calls[0];
    expect(await verifyToken(token as string)).toMatchObject({ sub: "7d3e9a41-2b6c-4f8e-a1d5-9c0b3e6f2a84", role: "USER", organizationId: null });
  });

  it("no crea una segunda cuenta con el mismo correo", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({ id: "1a8645fe-efc6-4104-8782-c51aa756c064" } as never);
    const res = await POST(request(person));
    expect(res.status).toBe(409);
    expect(prisma.user.create).not.toHaveBeenCalled();
    expect(vi.mocked((await cookies()).set)).not.toHaveBeenCalled();
  });

  it("exige una contraseña de al menos 8 caracteres", async () => {
    const res = await POST(request({ ...person, password: "corta1" }));
    expect(res.status).toBe(400);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it("incrementa el contador de sesión para exigir CAPTCHA ante altas repetidas sin penalizar cuentas", async () => {
    await POST(request(person));
    expect(prisma.securityEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "AUTH_FAILURE", detail: expect.objectContaining({ reason: "ACCOUNT_SIGNUP" }) }),
    });
  });
});
