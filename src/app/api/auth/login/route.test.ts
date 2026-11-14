import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ set: vi.fn(), get: vi.fn(), delete: vi.fn() }),
}));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
    user: { findUnique: vi.fn(), update: vi.fn().mockResolvedValue({}) },
  }),
  };
});

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { COOKIE_NAME, verifyToken } from "@/lib/jwt";
import { POST } from "./route";
import { anonCookie } from "@/test/tenant";

async function cookieSet() {
  return vi.mocked((await cookies()).set);
}

function request(email: string, password: string, extra: Record<string, unknown> = {}) {
  return new NextRequest("http://localhost/api/auth/login", {
    method: "POST",
    headers: { cookie: anonCookie(), "content-type": "application/json" },
    body: JSON.stringify({ email, password, ...extra }),
  });
}

const CORRECT_PASSWORD = "correcta123";
let correctHash: string;

const SLUGS: Record<string, string> = { "1880a14e-add6-4978-8853-156bf346bda4": "org-a-slug", "d087736a-ff3b-443e-8f72-6f1f2d12d25d": "org-b-slug" };

function membership(organizationId: string, role = "USER", status = "ACTIVE", state: Record<string, unknown> = {}) {
  return {
    role,
    active: true,
    status: "ACTIVE",
    organizationId,
    organization: { slug: SLUGS[organizationId] ?? `${organizationId}-slug`, status },
    ...state,
  };
}

function user(overrides: Record<string, unknown> = {}) {
  return {
    id: "d6d77053-92bc-4af6-8332-8bea8c4c6904",
    email: "u@test.cl",
    passwordHash: correctHash,
    name: "Usuario",
    platformAdmin: false,
    lastOrganizationId: "1880a14e-add6-4978-8853-156bf346bda4",
    memberships: [membership("1880a14e-add6-4978-8853-156bf346bda4")],
    ...overrides,
  } as never;
}

const platformUser = { platformAdmin: true, lastOrganizationId: null, memberships: [] };

describe("POST /api/auth/login", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    correctHash = await hashPassword(CORRECT_PASSWORD);
  });

  it("un intento fallido responde 401 sin bloquear ni tocar la cuenta (sin bloqueo, Fase 8 [val.])", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user());
    const res = await POST(request("u@test.cl", "incorrecta"));
    expect(res.status).toBe(401);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("guarda la sesión con la organización solo en la cookie", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user());
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD));
    const body = await res.json();
    expect(body.home).toBe("/user");
    expect(body.token).toBeUndefined();
    const [name, token] = (await cookieSet()).mock.calls[0];
    expect(name).toBe(COOKIE_NAME);
    expect((await verifyToken(token as string))?.organizationId).toBe("1880a14e-add6-4978-8853-156bf346bda4");
  });

  it("rechaza el login si la organización está suspendida", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user({ memberships: [membership("1880a14e-add6-4978-8853-156bf346bda4", "USER", "SUSPENDED")] }));
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD));
    expect(res.status).toBe(403);
    expect(await cookieSet()).not.toHaveBeenCalled();
  });

  it("permite al SUPER_ADMIN entrar sin organización", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user(platformUser));
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD));
    expect(res.status).toBe(200);
    expect((await res.json()).home).toBe("/platform");
  });

  it("entra por el enlace de su propia organización", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user());
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD, { organizationSlug: "org-a-slug" }));
    expect(res.status).toBe(200);
  });

  it("no entra por el enlace de otra organización aunque la clave sea correcta", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user());
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD, { organizationSlug: "org-b-slug" }));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("Credenciales inválidas");
    expect(await cookieSet()).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it("el SUPER_ADMIN no entra por el enlace de una organización", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user(platformUser));
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD, { organizationSlug: "org-a-slug" }));
    expect(res.status).toBe(401);
  });

  it("sin organizaciones entra a su cuenta, sin organización en la sesión", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user({ memberships: [], lastOrganizationId: null }));
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD));
    expect(res.status).toBe(200);
    expect((await res.json()).home).toBe("/cuenta");
    const [, token] = (await cookieSet()).mock.calls[0];
    expect(await verifyToken(token as string)).toMatchObject({ role: "USER", organizationId: null });
  });

  it("sin organizaciones no entra con una clave incorrecta", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user({ memberships: [] }));
    const res = await POST(request("u@test.cl", "incorrecta"));
    expect(res.status).toBe(401);
    expect(await cookieSet()).not.toHaveBeenCalled();
  });

  it("no entra a una organización con la solicitud pendiente ni con la membresía desactivada", async () => {
    const pending = membership("1880a14e-add6-4978-8853-156bf346bda4", "USER", "ACTIVE", { active: false, status: "PENDING" });
    const disabled = membership("d087736a-ff3b-443e-8f72-6f1f2d12d25d", "ADMIN", "ACTIVE", { active: false });
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user({ memberships: [pending, disabled] }));
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD));
    expect((await res.json()).home).toBe("/cuenta");
    const [, token] = (await cookieSet()).mock.calls[0];
    expect(await verifyToken(token as string)).toMatchObject({ role: "USER", organizationId: null });
  });

  it("por el enlace de una organización avisa que la solicitud sigue pendiente", async () => {
    const pending = membership("1880a14e-add6-4978-8853-156bf346bda4", "USER", "ACTIVE", { active: false, status: "PENDING" });
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user({ memberships: [pending] }));
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD, { organizationSlug: "org-a-slug" }));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("REQUEST_PENDING");
    expect(await cookieSet()).not.toHaveBeenCalled();
  });

  it("por el enlace de una organización no revela la solicitud pendiente si la clave es incorrecta", async () => {
    const pending = membership("1880a14e-add6-4978-8853-156bf346bda4", "USER", "ACTIVE", { active: false, status: "PENDING" });
    vi.mocked(prisma.user.findUnique).mockResolvedValue(user({ memberships: [pending] }));
    const res = await POST(request("u@test.cl", "incorrecta", { organizationSlug: "org-a-slug" }));
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBeUndefined();
  });

  it("con varias organizaciones entra a la última que usó y con el rol que tiene ahí", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(
      user({ lastOrganizationId: "d087736a-ff3b-443e-8f72-6f1f2d12d25d", memberships: [membership("1880a14e-add6-4978-8853-156bf346bda4"), membership("d087736a-ff3b-443e-8f72-6f1f2d12d25d", "GUARD")] })
    );
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD));
    expect((await res.json()).home).toBe("/guard");
    const [, token] = (await cookieSet()).mock.calls[0];
    expect(await verifyToken(token as string)).toMatchObject({ organizationId: "d087736a-ff3b-443e-8f72-6f1f2d12d25d", role: "GUARD" });
  });

  it("por el enlace de una organización entra a esa y la recuerda", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(
      user({ lastOrganizationId: "d087736a-ff3b-443e-8f72-6f1f2d12d25d", memberships: [membership("1880a14e-add6-4978-8853-156bf346bda4", "ADMIN"), membership("d087736a-ff3b-443e-8f72-6f1f2d12d25d")] })
    );
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD, { organizationSlug: "org-a-slug" }));
    expect((await res.json()).home).toBe("/admin");
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: "d6d77053-92bc-4af6-8332-8bea8c4c6904" }, data: { lastOrganizationId: "1880a14e-add6-4978-8853-156bf346bda4" } });
  });

  it("si una organización está suspendida entra a otra activa", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(
      user({ memberships: [membership("1880a14e-add6-4978-8853-156bf346bda4", "USER", "SUSPENDED"), membership("d087736a-ff3b-443e-8f72-6f1f2d12d25d")] })
    );
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD));
    expect(res.status).toBe(200);
    const [, token] = (await cookieSet()).mock.calls[0];
    expect((await verifyToken(token as string))?.organizationId).toBe("d087736a-ff3b-443e-8f72-6f1f2d12d25d");
  });
});

describe("POST /api/auth/login — capas del limitador (Fase 8, RT-07)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sin cookie de sesión emitida por el servidor exige CAPTCHA (descartarla no da intentos gratis)", async () => {
    const req = new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "u@test.cl", password: CORRECT_PASSWORD }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    expect(res.headers.get("X-Captcha-Required")).toBe("true");
    expect((await res.json()).code).toBe("CAPTCHA_REQUIRED");
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("tras 2 fallos de la cuenta exige CAPTCHA aunque la sesión sea nueva", async () => {
    vi.mocked(prisma.rateLimitCounter.findUnique).mockImplementation((async (args: { where: { key: string } }) =>
      args.where.key.startsWith("fail:acct:") ? { key: args.where.key, count: 2, windowStart: new Date(Math.floor(Date.now() / 900_000) * 900_000) } : null) as never);
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("CAPTCHA_REQUIRED");
  });

  it("un correo inexistente responde igual que una clave incorrecta y suma en la capa de cuenta", async () => {
    vi.mocked(prisma.rateLimitCounter.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null);
    const res = await POST(request("nadie@test.cl", "x"));
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("Credenciales inválidas");
    const keys = vi.mocked(prisma.$queryRaw).mock.calls.map((c) => (c as unknown[]).slice(1).join("|"));
    expect(keys.some((k) => k.includes("fail:acct:"))).toBe(true);
  });

  it("la cuota AUTH responde 429 con Retry-After", async () => {
    vi.mocked(prisma.rateLimitCounter.findUnique).mockResolvedValue(null);
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ count: 11, windowStart: new Date() }] as never);
    const res = await POST(request("u@test.cl", CORRECT_PASSWORD));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
  });
});
