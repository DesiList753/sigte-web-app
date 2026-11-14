import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("@/lib/actor", () => ({ loadActor: vi.fn() }));

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return {
    prisma: mockPrismaWithAudit({
      invitation: { findFirst: vi.fn(), delete: vi.fn().mockResolvedValue({}) },
    }),
  };
});

import { prisma } from "@/lib/prisma";
import { DELETE } from "./route";
import { ORG_A, ORG_B, auditedIn, onlyInOrg, params, tenantRequest } from "@/test/tenant";

async function revoke(as: Parameters<typeof tenantRequest>[1] = { role: "ADMIN" }) {
  const req = await tenantRequest("/api/invitations/46b80b96-6f6e-5eaa-a5fa-82dfc1177f6c", as, { method: "DELETE" });
  return DELETE(req, params({ id: "46b80b96-6f6e-5eaa-a5fa-82dfc1177f6c" }));
}

describe("DELETE /api/invitations/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.invitation.findFirst).mockImplementation(
      onlyInOrg(ORG_A, { id: "46b80b96-6f6e-5eaa-a5fa-82dfc1177f6c", email: "nueva@test.cl", role: "USER" })
    );
  });

  it("anula la invitación de su organización y deja auditoría", async () => {
    const res = await revoke();
    expect(res.status).toBe(200);
    expect(prisma.invitation.delete).toHaveBeenCalledWith({ where: { id: "46b80b96-6f6e-5eaa-a5fa-82dfc1177f6c" } });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(auditedIn(ORG_A, "DELETE", "USER"));
  });

  it("un ADMIN de otra organización no puede anularla", async () => {
    const res = await revoke({ role: "ADMIN", sub: "ab0ad969-64d9-5fe1-aa2a-7329a0ae4c88", organizationId: ORG_B });
    expect(res.status).toBe(404);
    expect(prisma.invitation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "46b80b96-6f6e-5eaa-a5fa-82dfc1177f6c", organizationId: ORG_B } })
    );
    expect(prisma.invitation.delete).not.toHaveBeenCalled();
  });

  it("solo la administración anula invitaciones", async () => {
    expect((await revoke({ role: "GUARD" })).status).toBe(403);
    expect(prisma.invitation.findFirst).not.toHaveBeenCalled();
  });
});
