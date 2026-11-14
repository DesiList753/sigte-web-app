import type { Role } from "@prisma/client";
import { prisma } from "./prisma";
import { isUuid } from "./ids";

const organizationSelect = {
  status: true,
  credentialsEnabled: true,
  slug: true,
  name: true,
  displayName: true,
  logoUrl: true,
  brandColor: true,
  plan: {
    select: {
      name: true,
      features: true,
      maxUsers: true,
      maxGuards: true,
      maxBlocks: true,
      maxVehicles: true,
    },
  },
} as const;

export async function loadActor(id: string, organizationId: string | null) {
  // Sesiones emitidas antes de la migración a UUID (sub = cuid) quedan inválidas
  // sin llegar a Prisma, que rechazaría el valor con P2023 (500).
  if (!isUuid(id) || (organizationId !== null && !isUuid(organizationId))) return null;
  if (!organizationId) {
    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true, platformAdmin: true },
    });
    if (!user?.platformAdmin) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: "SUPER_ADMIN" as Role,
      active: true,
      organizationId: null,
      organization: null,
    };
  }
  const membership = await prisma.membership.findUnique({
    where: { userId_organizationId: { userId: id, organizationId } },
    select: {
      role: true,
      active: true,
      status: true,
      user: { select: { id: true, email: true, name: true } },
      organization: { select: organizationSelect },
    },
  });
  if (!membership) return null;
  return {
    id: membership.user.id,
    email: membership.user.email,
    name: membership.user.name,
    role: membership.role,
    // Una solicitud pendiente o rechazada nunca abre la organización.
    active: membership.active && membership.status === "ACTIVE",
    organizationId: organizationId as string | null,
    organization: membership.organization,
  };
}

export function loadAccount(id: string) {
  if (!isUuid(id)) return Promise.resolve(null);
  // Fase 5: del RUT solo se lee el índice ciego (para comparar), nunca el cifrado.
  return prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, name: true, rutIndex: true, platformAdmin: true },
  });
}

export type Actor = NonNullable<Awaited<ReturnType<typeof loadActor>>>;

export type Account = NonNullable<Awaited<ReturnType<typeof loadAccount>>>;
