import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({ set: vi.fn(), get: vi.fn(), delete: vi.fn() }),
}));

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn(), loadAccount: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
    membership: { findUnique: vi.fn() },
    user: { update: vi.fn().mockResolvedValue({}) },
  }),
  };
});

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyToken } from "@/lib/jwt";
import { POST } from "./route";
import { ORG_A, ORG_B, accountRequest, onlyMemberOf, params } from "@/test/tenant";

async function cookieSet() {
  return vi.mocked((await cookies()).set);
}

async function switchTo(organizationId: string) {
  const req = await accountRequest("/api/auth/switch", { sub: "1185bc8e-750c-4561-86bc-b2da85fe00db" }, { method: "POST", body: { organizationId } });
  return POST(req, params({}));
}

describe("POST /api/auth/switch", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.membership.findUnique).mockImplementation(
      onlyMemberOf(ORG_B, { role: "GUARD", active: true, status: "ACTIVE", organization: { status: "ACTIVE" } })
    );
  });

  it("cambia a otra organización de la persona con el rol que tiene ahí", async () => {
    const res = await switchTo(ORG_B);
    expect(res.status).toBe(200);
    expect((await res.json()).home).toBe("/guard");
    expect(prisma.membership.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId_organizationId: { userId: "1185bc8e-750c-4561-86bc-b2da85fe00db", organizationId: ORG_B } } })
    );
    const [, token] = (await cookieSet()).mock.calls[0];
    expect(await verifyToken(token as string)).toMatchObject({ sub: "1185bc8e-750c-4561-86bc-b2da85fe00db", organizationId: ORG_B, role: "GUARD" });
    expect(prisma.user.update).toHaveBeenCalledWith({ where: { id: "1185bc8e-750c-4561-86bc-b2da85fe00db" }, data: { lastOrganizationId: ORG_B } });
  });

  it("no deja entrar a una organización a la que la persona no pertenece", async () => {
    const res = await switchTo("01c85324-28be-49af-893f-2d7466119b96");
    expect(res.status).toBe(404);
    expect(await cookieSet()).not.toHaveBeenCalled();
  });

  it("no deja entrar con una membresía desactivada", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue({
      role: "USER",
      active: false,
      status: "ACTIVE",
      organization: { status: "ACTIVE" },
    } as never);
    const res = await switchTo(ORG_B);
    expect(res.status).toBe(404);
    expect(await cookieSet()).not.toHaveBeenCalled();
  });

  it("no deja entrar a una organización suspendida", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue({
      role: "USER",
      active: true,
      status: "ACTIVE",
      organization: { status: "SUSPENDED" },
    } as never);
    const res = await switchTo(ORG_B);
    expect(res.status).toBe(403);
    expect(await cookieSet()).not.toHaveBeenCalled();
  });

  it("no deja entrar con una solicitud que aún no ha sido aceptada", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue({
      role: "USER",
      active: false,
      status: "PENDING",
      organization: { status: "ACTIVE" },
    } as never);
    const res = await switchTo(ORG_B);
    expect(res.status).toBe(404);
    expect(await cookieSet()).not.toHaveBeenCalled();
  });

  it("pide sesión y no aplica a VanillaSoft", async () => {
    const req = await accountRequest(
      "/api/auth/switch",
      { sub: "root", platformAdmin: true },
      { method: "POST", body: { organizationId: ORG_A } }
    );
    const res = await POST(req, params({}));
    expect(res.status).toBe(401);
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();
    expect(prisma.securityEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: "TENANT_DENIED" }),
    });
  });

  it("aplica cuota AUTH por sesión", async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValueOnce([{ count: 11, windowStart: new Date() }] as never);
    const res = await switchTo(ORG_B);
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe("RATE_LIMITED");
    expect(prisma.membership.findUnique).not.toHaveBeenCalled();
  });
});
