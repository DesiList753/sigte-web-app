import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError, withTenant } from "@/lib/api";
import { recordAudit } from "@/lib/audit";
import { maskEmail } from "@/lib/masking";

export const DELETE = withTenant<{ id: string }>(
  async (_req, { session, params }) => {
    const organizationId = session.organizationId;
    const invitation = await prisma.invitation.findFirst({
      where: { id: params.id, organizationId },
      select: { id: true, email: true, role: true },
    });
    if (!invitation) return jsonError(404, "Invitación no encontrada");

    await prisma.$transaction(async (tx) => {
      await tx.invitation.delete({ where: { id: invitation.id } });
      await recordAudit(tx, {
        organizationId,
        actor: session,
        action: "DELETE",
        entity: "USER",
        entityId: invitation.id,
        detail: { invitationId: invitation.id, email: maskEmail(invitation.email), role: invitation.role, invitation: true },
      });
    });
    return NextResponse.json({ ok: true });
  },
  { roles: ["ADMIN"] }
);
