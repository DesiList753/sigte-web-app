import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ACCOUNT_HOME, hashPassword, homePath, setSessionCookie, verifyPassword } from "@/lib/auth";
import { signToken } from "@/lib/jwt";
import { jsonError, parseJson, validate } from "@/lib/api";
import {
  addMember,
  closedBlock,
  emailBlock,
  joinOrganizationSelect,
  pendingFor,
  previousRequestBlock,
  profileOf,
  rutBlock,
  seatBlock,
  staffFields,
  studentFields,
  usesCredentials,
} from "@/lib/join";
import { rutData } from "@/lib/pii";
import { authFailure, authGate } from "@/lib/auth-gate";

const targetSchema = z.looseObject({ organizationSlug: z.string().min(1), turnstileToken: z.string().max(2048).optional() });

const baseFields = {
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(1),
  phone: z.string().min(6, "Teléfono inválido"),
};

const basicSchema = z.object(baseFields);

const academicSchema = z.discriminatedUnion("userType", [
  z.object({ ...baseFields, ...staffFields }),
  z.object({ ...baseFields, ...studentFields }),
]);

export async function POST(req: NextRequest) {
  const target = await parseJson(req, targetSchema);
  if (!target.ok) return target.response;

  const org = await prisma.organization.findUnique({
    where: { slug: target.data.organizationSlug },
    select: joinOrganizationSelect,
  });
  if (!org) return jsonError(404, "Organización no encontrada");
  const closed = closedBlock(org);
  if (closed) return closed;

  const form =
    org.registrationForm === "ACADEMIC" ? validate(target.data, academicSchema) : validate(target.data, basicSchema);
  if (!form.ok) return form.response;

  const data = form.data;
  const emailLower = data.email.toLowerCase();
  const wrongEmail = emailBlock(org, emailLower);
  if (wrongEmail) return wrongEmail;

  // Fase 8: el registro con una cuenta existente verifica su contraseña, así
  // que se protege igual que el login.
  const gate = await authGate(req, { action: "register", account: emailLower, turnstileToken: target.data.turnstileToken });
  if (!gate.ok) return gate.response;
  const { member, rut } = profileOf(data, usesCredentials(org));
  const existing = await prisma.user.findUnique({
    where: { email: emailLower },
    select: {
      id: true,
      passwordHash: true,
      platformAdmin: true,
      rutIndex: true,
      memberships: { where: { organizationId: org.id }, select: { id: true, status: true } },
    },
  });
  const previous = existing?.memberships[0];

  if (existing) {
    if (existing.platformAdmin) return jsonError(409, "El email ya está registrado");
    if (!(await verifyPassword(data.password, existing.passwordHash))) {
      const failure = await authFailure(req, gate.refs, { reason: "BAD_PASSWORD" });
      return jsonError(
        409,
        "Ese correo ya tiene cuenta en S.I.G.T.E. Escribe tu contraseña actual para unirte a esta organización.",
        { code: "ACCOUNT_EXISTS", captchaRequired: failure.captchaRequired }
      );
    }
    const repeated = previousRequestBlock(previous);
    if (repeated) return repeated;
  } else if (data.password.length < 8) {
    return jsonError(400, "La contraseña debe tener al menos 8 caracteres");
  }

  const rutProblem = await rutBlock(rut, existing?.rutIndex);
  if (rutProblem) return rutProblem;
  const noSeat = await seatBlock(org, member.credentialId, previous?.id);
  if (noSeat) return noSeat;

  const setsRut = !!rut && !existing?.rutIndex;
  const passwordHash = existing ? null : await hashPassword(data.password);
  // El id se genera antes del create porque la AAD del RUT cifrado lo incluye (Fase 5).
  const newId = randomUUID();
  const pending = pendingFor(org.joinPolicy);
  const lastOrganization = pending ? {} : { lastOrganizationId: org.id };
  const user = await prisma.$transaction(async (tx) => {
    const person = existing
      ? await tx.user.update({
          where: { id: existing.id },
          data: { ...lastOrganization, ...(setsRut ? rutData(existing.id, rut!) : {}) },
          select: { id: true, email: true, name: true },
        })
      : await tx.user.create({
          data: {
            id: newId,
            email: emailLower,
            passwordHash: passwordHash!,
            name: data.name,
            phone: data.phone,
            ...(rut ? rutData(newId, rut) : {}),
            ...lastOrganization,
          },
          select: { id: true, email: true, name: true },
        });
    await addMember(tx, { org, person, member, previousId: previous?.id });
    return person;
  });

  const organizationId = pending ? null : org.id;
  const token = await signToken({ sub: user.id, email: user.email, role: "USER", name: user.name, organizationId });
  await setSessionCookie(token, "USER");

  return NextResponse.json({
    id: user.id,
    email: user.email,
    name: user.name,
    role: "USER",
    organizationId,
    joined: !!existing,
    pending,
    home: pending ? ACCOUNT_HOME : homePath("USER"),
  });
}
