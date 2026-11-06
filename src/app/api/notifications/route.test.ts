import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
    notification: {
      findMany: vi.fn().mockResolvedValue([]),
      count: vi.fn().mockResolvedValue(3),
      updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  }),
  };
});

import { prisma } from "@/lib/prisma";
import { GET, POST } from "./route";
import { ORG_A, params, tenantRequest } from "@/test/tenant";

describe("/api/notifications", () => {
  beforeEach(() => vi.clearAllMocks());

  it("solo devuelve las notificaciones del usuario en la organización activa", async () => {
    await GET(await tenantRequest("/api/notifications", { role: "USER", sub: "ba513e5d-1619-4430-8d09-0b44b34598d5" }), params({}));
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: ORG_A, userId: "ba513e5d-1619-4430-8d09-0b44b34598d5" } })
    );
  });

  it("entrega solo el contador de no leídas cuando se pide summary=true", async () => {
    const res = await GET(
      await tenantRequest("/api/notifications?summary=true", { role: "USER", sub: "ba513e5d-1619-4430-8d09-0b44b34598d5" }),
      params({})
    );
    expect(await res.json()).toEqual({ unreadCount: 3 });
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { organizationId: ORG_A, userId: "ba513e5d-1619-4430-8d09-0b44b34598d5", read: false },
    });
  });

  it("solo marca como leídas las notificaciones propias dentro de la organización activa", async () => {
    const req = await tenantRequest(
      "/api/notifications",
      { role: "USER", sub: "ba513e5d-1619-4430-8d09-0b44b34598d5" },
      { method: "POST", body: { ids: ["a4386734-91da-4e81-88ea-e77373b6a467", "09aacc25-adba-4f3a-84cc-e706e9f3c55d"] } }
    );
    await POST(req, params({}));
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["a4386734-91da-4e81-88ea-e77373b6a467", "09aacc25-adba-4f3a-84cc-e706e9f3c55d"] }, organizationId: ORG_A, userId: "ba513e5d-1619-4430-8d09-0b44b34598d5" },
      data: { read: true },
    });
  });

  it("permite marcar todas las no leídas de su organización con all=true", async () => {
    const req = await tenantRequest(
      "/api/notifications",
      { role: "GUARD", sub: "41feec24-9c0f-43b9-817b-32dd2cb3d55e" },
      { method: "POST", body: { all: true } }
    );
    await POST(req, params({}));
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { organizationId: ORG_A, userId: "41feec24-9c0f-43b9-817b-32dd2cb3d55e", read: false },
      data: { read: true },
    });
  });
});
