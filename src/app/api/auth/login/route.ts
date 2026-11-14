import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ACCOUNT_HOME, homePath, setSessionCookie, verifyPassword } from "@/lib/auth";
import { signToken } from "@/lib/jwt";
import { jsonError, parseJson } from "@/lib/api";
import { authFailure, authGate, authSuccess } from "@/lib/auth-gate";

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  organizationSlug: z.string().min(1).optional(),
  turnstileToken: z.string().max(2048).optional(),
});

export async function POST(req: NextRequest) {
  const parsed = await parseJson(req, schema);
  if (!parsed.ok) return parsed.response;

  const { email, password, organizationSlug, turnstileToken } = parsed.data;
  // Fase 8: cuotas y CAPTCHA por capas (sesión, cuenta y global), sin IP.
  const gate = await authGate(req, { action: "login", account: email, turnstileToken });
  if (!gate.ok) return gate.response;
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      platformAdmin: true,
      lastOrganizationId: true,
      memberships: {
        orderBy: { createdAt: "asc" },
        select: {
          role: true,
          active: true,
          status: true,
          organizationId: true,
          organization: { select: { slug: true, status: true } },
        },
      },
    },
  });

  const scoped = organizationSlug
    ? (user?.memberships ?? []).filter((m) => m.organization.slug === organizationSlug)
    : (user?.memberships ?? []);
  const memberships = scoped.filter((m) => m.active && m.status === "ACTIVE");
  const waiting = scoped.some((m) => m.status === "PENDING");
  const platform = !!user?.platformAdmin && !organizationSlug;
  // Una cuenta sin organización activa también puede entrar (a /cuenta); con
  // organizationSlug, solo si es miembro o tiene una solicitud pendiente.
  if (!user || (organizationSlug && memberships.length === 0 && !waiting)) {
    // Los correos inexistentes también suman en la capa de cuenta: no se revela si existen.
    const failure = await authFailure(req, gate.refs, { reason: "UNKNOWN_ACCOUNT" });
    return jsonError(401, "Credenciales inválidas", { captchaRequired: failure.captchaRequired });
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    const failure = await authFailure(req, gate.refs, { reason: "BAD_PASSWORD" });
    return jsonError(401, "Credenciales inválidas", { captchaRequired: failure.captchaRequired });
  }

  if (organizationSlug && memberships.length === 0) {
    return jsonError(403, "Tu solicitud de ingreso todavía no ha sido aceptada por la organización.", {
      code: "REQUEST_PENDING",
    });
  }

  const available = memberships.filter((m) => m.organization.status === "ACTIVE");
  if (!platform && memberships.length > 0 && available.length === 0) {
    return jsonError(403, "La cuenta de tu organización está suspendida", { code: "ORG_SUSPENDED" });
  }
  const chosen = platform
    ? null
    : (available.find((m) => m.organizationId === user.lastOrganizationId) ?? available[0] ?? null);

  const role = chosen?.role ?? (platform ? "SUPER_ADMIN" : "USER");
  const organizationId = chosen?.organizationId ?? null;
  if (organizationId && organizationId !== user.lastOrganizationId) {
    await prisma.user.update({ where: { id: user.id }, data: { lastOrganizationId: organizationId } });
  }

  await authSuccess(gate.refs);
  const token = await signToken({ sub: user.id, email: user.email, role, name: user.name, organizationId });
  await setSessionCookie(token, role);

  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    role,
    organizationId,
    home: platform || chosen ? homePath(role) : ACCOUNT_HOME,
  });
}
