import { NextRequest } from "next/server";
import { expect, vi } from "vitest";
import { tid } from "./ids";
import type { OrganizationStatus } from "@prisma/client";
import { loadAccount, loadActor } from "@/lib/actor";
import { COOKIE_NAME, signToken } from "@/lib/jwt";
import { ANON_COOKIE, newAnonCookieValue } from "@/lib/session-id";
import type { TenantRole } from "@/lib/auth";
import type { PlanInfo } from "@/lib/plan";

export const ORG_A = "1880a14e-add6-4978-8853-156bf346bda4";
export const ORG_B = "d087736a-ff3b-443e-8f72-6f1f2d12d25d";
/** Cuenta personal de las pruebas de withAccount (correo persona-1@test.cl). */
export const PERSON = "5b1f7c2e-8a4d-4c1e-9f3a-2d6b8e0c4a71";

export const ORG_BRAND = {
  slug: "org-a-slug",
  name: "Organización A",
  displayName: "Org A",
  logoUrl: null,
  brandColor: null,
};

export const FULL_PLAN: PlanInfo = {
  name: "Prueba",
  features: ["QR", "INFRACTIONS", "REPORTS", "CREDENTIALS", "LPR"],
  maxUsers: null,
  maxGuards: null,
  maxBlocks: null,
  maxVehicles: null,
};

type As = {
  role: TenantRole;
  sub?: string;
  organizationId?: string;
  status?: OrganizationStatus;
  active?: boolean;
  credentials?: boolean;
  plan?: Partial<PlanInfo>;
};

type Init = { method?: string; body?: unknown };

function build(path: string, token: string, init: Init) {
  const headers: Record<string, string> = { cookie: `${COOKIE_NAME}=${token}` };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  return new NextRequest(`http://localhost${path}`, {
    method: init.method ?? "GET",
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

export async function tenantRequest(path: string, as: As, init: Init = {}) {
  const sub = as.sub ?? tid(`${as.role.toLowerCase()}-a`);
  const organizationId = as.organizationId ?? ORG_A;
  const email = `${sub}@test.cl`;
  vi.mocked(loadActor).mockResolvedValue({
    id: sub,
    email,
    name: sub,
    role: as.role,
    active: as.active ?? true,
    organizationId,
    organization: {
      status: as.status ?? "ACTIVE",
      credentialsEnabled: as.credentials ?? true,
      ...ORG_BRAND,
      plan: { ...FULL_PLAN, ...as.plan },
    },
  });
  const token = await signToken({ sub, email, role: as.role, name: sub, organizationId });
  return build(path, token, init);
}

export async function platformRequest(path: string, init: Init = {}) {
  vi.mocked(loadActor).mockResolvedValue({
    id: "63a9f0ea-7bb9-4050-896b-649e85481845",
    email: "root@vanillasoft.test",
    name: "Equipo VanillaSoft",
    role: "SUPER_ADMIN",
    active: true,
    organizationId: null,
    organization: null,
  });
  const token = await signToken({
    sub: "63a9f0ea-7bb9-4050-896b-649e85481845",
    email: "root@vanillasoft.test",
    role: "SUPER_ADMIN",
    name: "Equipo VanillaSoft",
    organizationId: null,
  });
  return build(path, token, init);
}

type AsAccount = { sub?: string; email?: string; rutIndex?: string | null; platformAdmin?: boolean };

export async function accountRequest(path: string, as: AsAccount = {}, init: Init = {}) {
  const sub = as.sub ?? PERSON;
  const email = as.email ?? (sub === PERSON ? "persona-1@test.cl" : `${sub}@test.cl`);
  vi.mocked(loadAccount).mockResolvedValue({
    id: sub,
    email,
    name: sub,
    rutIndex: as.rutIndex ?? null,
    platformAdmin: as.platformAdmin ?? false,
  });
  const token = await signToken({ sub, email, role: "USER", name: sub, organizationId: null });
  return build(path, token, init);
}

export function params<T>(value: T) {
  return { params: Promise.resolve(value) };
}

export function onlyInOrg<T>(organizationId: string, record: T) {
  return (async (args?: { where?: { organizationId?: string } }) =>
    args?.where?.organizationId === organizationId ? record : null) as never;
}

export function onlyMemberOf<T>(organizationId: string, record: T) {
  return (async (args?: { where?: { userId_organizationId?: { organizationId?: string } } }) =>
    args?.where?.userId_organizationId?.organizationId === organizationId ? record : null) as never;
}

export function scopedTo(organizationId: string) {
  return expect.objectContaining({ where: expect.objectContaining({ organizationId }) });
}

export function auditedIn(organizationId: string, action: string, entity: string) {
  return expect.objectContaining({
    data: expect.objectContaining({ organizationId, action, entity }),
  });
}

/** Cookie de sesión anónima válida (Fase 8): sin ella, los endpoints de auth exigen CAPTCHA. */
export function anonCookie(): string {
  return `${ANON_COOKIE}=${newAnonCookieValue()}`;
}
