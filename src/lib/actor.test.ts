import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("./prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    membership: { findUnique: vi.fn() },
  },
}));

import { prisma } from "./prisma";
import { loadActor } from "./actor";

describe("loadActor", () => {
  beforeEach(() => vi.clearAllMocks());

  it("arma la sesión de una organización desde la membresía de la persona", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue({
      role: "GUARD",
      active: true,
      status: "ACTIVE",
      user: { id: "1185bc8e-750c-4561-86bc-b2da85fe00db", email: "p@test.cl", name: "Persona" },
      organization: { status: "ACTIVE" },
    } as never);
    const actor = await loadActor("1185bc8e-750c-4561-86bc-b2da85fe00db", "d087736a-ff3b-443e-8f72-6f1f2d12d25d");
    expect(prisma.membership.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId_organizationId: { userId: "1185bc8e-750c-4561-86bc-b2da85fe00db", organizationId: "d087736a-ff3b-443e-8f72-6f1f2d12d25d" } } })
    );
    expect(actor).toMatchObject({ id: "1185bc8e-750c-4561-86bc-b2da85fe00db", role: "GUARD", active: true, organizationId: "d087736a-ff3b-443e-8f72-6f1f2d12d25d" });
  });

  it("una solicitud pendiente nunca abre la organización, aunque quede activa", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue({
      role: "USER",
      active: true,
      status: "PENDING",
      user: { id: "1185bc8e-750c-4561-86bc-b2da85fe00db", email: "p@test.cl", name: "Persona" },
      organization: { status: "ACTIVE" },
    } as never);
    const actor = await loadActor("1185bc8e-750c-4561-86bc-b2da85fe00db", "d087736a-ff3b-443e-8f72-6f1f2d12d25d");
    expect(actor?.active).toBe(false);
  });

  it("sin membresía en esa organización no hay sesión", async () => {
    vi.mocked(prisma.membership.findUnique).mockResolvedValue(null);
    expect(await loadActor("1185bc8e-750c-4561-86bc-b2da85fe00db", "01c85324-28be-49af-893f-2d7466119b96")).toBeNull();
  });

  it("sin organización solo VanillaSoft tiene sesión", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "63a9f0ea-7bb9-4050-896b-649e85481845",
      email: "r@test.cl",
      name: "Root",
      platformAdmin: true,
    } as never);
    expect(await loadActor("63a9f0ea-7bb9-4050-896b-649e85481845", null)).toMatchObject({ role: "SUPER_ADMIN", organizationId: null });

    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce({
      id: "1185bc8e-750c-4561-86bc-b2da85fe00db",
      email: "p@test.cl",
      name: "Persona",
      platformAdmin: false,
    } as never);
    expect(await loadActor("1185bc8e-750c-4561-86bc-b2da85fe00db", null)).toBeNull();
  });
});
