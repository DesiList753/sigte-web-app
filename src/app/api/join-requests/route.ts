import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/api";
import { readRut } from "@/lib/pii";
import { maskRut } from "@/lib/masking";

export const GET = withTenant(
  async (_req, { session }) => {
    const memberships = await prisma.membership.findMany({
      where: { organizationId: session.organizationId, status: "PENDING" },
      orderBy: { updatedAt: "asc" },
      select: {
        id: true,
        userType: true,
        position: true,
        department: true,
        academicDepartment: true,
        career: true,
        credentialId: true,
        updatedAt: true,
        user: { select: { id: true, name: true, email: true, phone: true, rutCipher: true } },
      },
    });
    // Fase 5: el RUT se descifra solo para mostrarlo enmascarado, como en Usuarios.
    const requests = memberships.map(({ user: { id: userId, rutCipher, ...user }, updatedAt, ...membership }) => {
      const rut = readRut({ id: userId, rutCipher });
      return { ...user, rut: rut ? maskRut(rut) : null, ...membership, requestedAt: updatedAt };
    });
    return NextResponse.json({ requests });
  },
  { roles: ["ADMIN"] }
);
