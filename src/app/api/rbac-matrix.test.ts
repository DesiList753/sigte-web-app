import { describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join, relative } from "path";
import { NextRequest } from "next/server";
import type { TenantRole } from "@/lib/auth";
import { ORG_A, params, tenantRequest } from "@/test/tenant";

/**
 * RQ-06: matriz RBAC automática. Recorre TODOS los route.ts de src/app/api y,
 * según el envoltorio de cada método (withTenant con `roles`, withPlatform,
 * withAccount),
 * lo invoca sin sesión y con cada rol que no debería entrar. Una ruta nueva sin
 * envoltorio hace fallar la prueba hasta que se declare pública aquí, con su
 * motivo.
 */
vi.mock("@/lib/actor", () => ({ loadActor: vi.fn(), loadAccount: vi.fn() }));
vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return { prisma: mockPrismaWithAudit({}) };
});

/** Rutas sin sesión de usuario, con su propio control. */
const PUBLIC: Record<string, string> = {
  "auth/account": "pública interactiva (alta de cuenta): capas de RT-07 y Turnstile",
  "auth/forgot-password": "pública interactiva: capas de RT-07 y Turnstile",
  "auth/login": "pública interactiva: capas de RT-07 y Turnstile",
  "auth/logout": "solo borra la cookie de sesión",
  "auth/me": "sin sesión responde { user: null } y no expone datos",
  "auth/register": "pública interactiva: capas de RT-07 y Turnstile",
  "auth/reset-password": "pública interactiva: token de un solo uso y Turnstile",
  "auth/signup": "pública interactiva: capas de RT-07 y Turnstile",
  "auth/switch": "revalida la membresía del usuario de la sesión",
  "access/lpr": "clave de dispositivo (withLprDevice)",
  "access/lpr/heartbeat": "clave de dispositivo (withLprDevice)",
  "cron/pruning": "Authorization: Bearer CRON_SECRET",
};

const METHODS = ["GET", "POST", "PATCH", "PUT", "DELETE"] as const;
const ROLES: TenantRole[] = ["USER", "GUARD", "ADMIN"];
const API = join(process.cwd(), "src/app/api");
const FAKE_ID = "0f8b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d";

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return routeFiles(full);
    return name === "route.ts" ? [full] : [];
  });
}

type Entry = { route: string; file: string; method: string; kind: "tenant" | "platform" | "account" | "other"; roles: TenantRole[] | null };

function entries(): Entry[] {
  return routeFiles(API).flatMap((file) => {
    const route = relative(API, file).replace(/\/route\.ts$/, "");
    const src = readFileSync(file, "utf8");
    return METHODS.filter((m) => new RegExp(`export (const|async function|function) ${m}\\b`).test(src)).map((method) => {
      const start = src.search(new RegExp(`export (const|async function|function) ${method}\\b`));
      const next = src.slice(start + 1).search(/\nexport (const|async function|function) /);
      const segment = next === -1 ? src.slice(start) : src.slice(start, start + 1 + next);
      const kind = /=\s*withPlatform/.test(segment)
        ? "platform"
        : /=\s*withTenant/.test(segment)
          ? "tenant"
          : /=\s*withAccount/.test(segment)
            ? "account"
            : "other";
      const rolesMatch = segment.match(/roles:\s*\[([^\]]*)\]/);
      const roles = rolesMatch ? (rolesMatch[1].match(/"(\w+)"/g) ?? []).map((r) => r.replace(/"/g, "") as TenantRole) : null;
      return { route, file, method, kind, roles } as Entry;
    });
  });
}

const ALL = entries();
const urlFor = (route: string) => "/api/" + route.replace(/\[[^\]]+\]/g, FAKE_ID);
const paramsFor = (route: string) =>
  params(Object.fromEntries([...route.matchAll(/\[([^\]]+)\]/g)].map((m) => [m[1], FAKE_ID])));

async function call(e: Entry, req: NextRequest) {
  const mod = await import(/* @vite-ignore */ e.file);
  return (mod[e.method] as (r: NextRequest, c: unknown) => Promise<Response>)(req, paramsFor(e.route));
}

const anonymous = (e: Entry) =>
  new NextRequest(`http://localhost${urlFor(e.route)}`, {
    method: e.method,
    headers: e.method === "GET" ? {} : { "content-type": "application/json" },
    body: e.method === "GET" ? undefined : "{}",
  });

describe("RQ-06 · matriz RBAC de todos los endpoints", () => {
  it("cada método está envuelto (withTenant/withPlatform/withAccount) o declarado público con su motivo", () => {
    const loose = ALL.filter((e) => e.kind === "other" && !(e.route in PUBLIC)).map((e) => `${e.method} /api/${e.route}`);
    expect(loose).toEqual([]);
    expect(ALL.length).toBeGreaterThan(40);
  });

  const protectedRoutes = ALL.filter((e) => e.kind !== "other");
  it.each(protectedRoutes.map((e) => [`${e.method} /api/${e.route}`, e] as const))("%s sin sesión → 401", async (_n, e) => {
    expect((await call(e, anonymous(e))).status).toBe(401);
  });

  const denials = ALL.flatMap((e) => {
    if (e.kind === "platform") return ROLES.map((role) => [e, role] as const);
    if (e.kind === "tenant" && e.roles) return ROLES.filter((r) => !e.roles!.includes(r)).map((role) => [e, role] as const);
    return [];
  });
  it.each(denials.map(([e, role]) => [`${e.method} /api/${e.route} como ${role}`, e, role] as const))(
    "%s → 403",
    async (_n, e, role) => {
      const req = await tenantRequest(urlFor(e.route), { role, organizationId: ORG_A }, e.method === "GET" ? {} : { method: e.method, body: {} });
      expect((await call(e, req)).status).toBe(403);
    }
  );
});
