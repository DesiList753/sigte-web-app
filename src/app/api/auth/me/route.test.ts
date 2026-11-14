import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
    membership: {
      findMany: vi.fn().mockResolvedValue([
        { role: "ADMIN", credentialId: "A-1", organization: { id: "1880a14e-add6-4978-8853-156bf346bda4", slug: "a", displayName: "Org A", status: "ACTIVE" } },
        { role: "USER", credentialId: null, organization: { id: "40b66312-f779-43ea-86d7-dfceed2e4b05", slug: "c", displayName: "Org C", status: "ACTIVE" } },
      ]),
    },
  }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET } from "./route";
import { tenantRequest } from "@/test/tenant";

describe("GET /api/auth/me", () => {
  beforeEach(() => vi.clearAllMocks());

  it("devuelve null sin sesión", async () => {
    const res = await GET(new NextRequest("http://localhost/api/auth/me"));
    expect((await res.json()).user).toBeNull();
    expect(prisma.membership.findMany).not.toHaveBeenCalled();
  });

  it("devuelve a la persona de la sesión con su organización activa y sus otras organizaciones", async () => {
    const res = await GET(await tenantRequest("/api/auth/me", { role: "ADMIN" }));
    const { user } = await res.json();
    expect(prisma.membership.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "1806ef2b-fe38-460e-85e3-7dd0c2aa14eb", active: true, status: "ACTIVE" } })
    );
    expect(user).toMatchObject({ id: "1806ef2b-fe38-460e-85e3-7dd0c2aa14eb", role: "ADMIN", credentialId: "A-1", organization: { id: "1880a14e-add6-4978-8853-156bf346bda4" } });
    expect(user.organizations.map((o: { id: string }) => o.id)).toEqual(["1880a14e-add6-4978-8853-156bf346bda4", "40b66312-f779-43ea-86d7-dfceed2e4b05"]);
  });
});
