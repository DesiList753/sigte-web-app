import { randomUUID } from "crypto";
import { NextRequest } from "next/server";
import { PrismaClient, type PlanFeature, type Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { COOKIE_NAME, signToken } from "@/lib/jwt";
import { hashPassword } from "@/lib/auth";
import { vehicleCreateData } from "@/lib/pii";
import { ANON_COOKIE, newAnonCookieValue } from "@/lib/session-id";

/** Cliente con la credencial del propietario (DIRECT_URL): solo para simular ataques internos. */
export const owner = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL });

export const PASSWORD = "clave-de-prueba-123";

const short = () => randomUUID().slice(0, 8);

export async function createOrg(features: PlanFeature[] = ["QR", "INFRACTIONS", "REPORTS", "LPR"]) {
  const plan = await prisma.plan.create({ data: { code: `it-${short()}`, name: "Integración", features } });
  const slug = `it-${short()}`;
  return prisma.organization.create({ data: { slug, name: slug, displayName: slug, planId: plan.id } });
}

export async function createMember(organizationId: string, role: Role, name = "Persona Prueba") {
  const user = await prisma.user.create({
    data: { email: `${short()}@integracion.test`, name, passwordHash: await hashPassword(PASSWORD) },
  });
  await prisma.membership.create({ data: { userId: user.id, organizationId, role } });
  return user;
}

export async function createVehicle(organizationId: string, ownerId: string, plate: string, authorized = true) {
  return prisma.vehicle.create({ data: { ...vehicleCreateData(organizationId, plate), organizationId, ownerId, authorized } });
}

type Init = { method?: string; body?: unknown; headers?: Record<string, string> };

function build(path: string, cookie: string | null, init: Init = {}) {
  const headers: Record<string, string> = { ...(init.headers ?? {}) };
  if (cookie) headers.cookie = cookie;
  if (init.body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`http://localhost${path}`, {
    method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

/** Petición con la sesión real de un miembro (la membresía se revalida contra la BD). */
export async function asMember(user: { id: string; email: string; name: string }, role: Role, organizationId: string, path: string, init?: Init, sid?: string) {
  const token = await signToken({ sub: user.id, email: user.email, name: user.name, role, organizationId, sid });
  return build(path, `${COOKIE_NAME}=${token}`, init);
}

/** Crea un SUPER_ADMIN y devuelve una petición firmada para rutas /api/platform/*. */
export async function asPlatform(path: string, init?: Init) {
  const user = await prisma.user.create({
    data: { email: `sa-${short()}@integracion.test`, name: "Super Admin", passwordHash: await hashPassword(PASSWORD), platformAdmin: true },
  });
  const token = await signToken({ sub: user.id, email: user.email, name: user.name, role: "SUPER_ADMIN", organizationId: null });
  return build(path, `${COOKIE_NAME}=${token}`, init);
}

/** Petición anónima con una cookie de sesión anónima firmada (o sin cookie con `null`). */
export function anonymous(path: string, init?: Init, anonCookie: string | null = newAnonCookieValue()) {
  return build(path, anonCookie ? `${ANON_COOKIE}=${anonCookie}` : null, init);
}

export const params = <T,>(value: T) => ({ params: Promise.resolve(value) });
