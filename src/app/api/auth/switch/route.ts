import { NextResponse } from "next/server";
import { z } from "zod";
import { idParam } from "@/lib/ids";
import { prisma } from "@/lib/prisma";
import { homePath, setSessionCookie } from "@/lib/auth";
import { signToken } from "@/lib/jwt";
import { jsonError, parseJson, withAccount } from "@/lib/api";

const schema = z.object({ organizationId: idParam });

export const POST = withAccount(
  async (req, { account }) => {
    const parsed = await parseJson(req, schema);
    if (!parsed.ok) return parsed.response;
    const { organizationId } = parsed.data;

    const membership = await prisma.membership.findUnique({
      where: { userId_organizationId: { userId: account.id, organizationId } },
      select: { role: true, active: true, status: true, organization: { select: { status: true } } },
    });
    if (!membership?.active || membership.status !== "ACTIVE") return jsonError(404, "No perteneces a esa organización");
    if (membership.organization.status !== "ACTIVE") {
      return jsonError(403, "La cuenta de esa organización está suspendida", { code: "ORG_SUSPENDED" });
    }

    await prisma.user.update({ where: { id: account.id }, data: { lastOrganizationId: organizationId } });
    const token = await signToken({
      sub: account.id,
      email: account.email,
      role: membership.role,
      name: account.name,
      organizationId,
    });
    await setSessionCookie(token, membership.role);
    return NextResponse.json({ home: homePath(membership.role) });
  },
  { rateLimit: "AUTH" }
);
