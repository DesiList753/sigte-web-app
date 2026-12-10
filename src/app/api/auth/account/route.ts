import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ACCOUNT_HOME, hashPassword, setSessionCookie } from "@/lib/auth";
import { signToken } from "@/lib/jwt";
import { jsonError, parseJson } from "@/lib/api";
import { authFailure, authGate } from "@/lib/auth-gate";

const schema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre completo"),
  email: z.string().email("Correo inválido"),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
  phone: z.string().trim().min(6, "Teléfono inválido"),
  turnstileToken: z.string().max(2048).optional(),
});

export async function POST(req: NextRequest) {
  const parsed = await parseJson(req, schema);
  if (!parsed.ok) return parsed.response;
  const { name, password, phone } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  // Fase 8: alta pública de cuenta, con la misma compuerta (cuota y CAPTCHA) que el alta de organización.
  const gate = await authGate(req, { action: "signup", account: email, turnstileToken: parsed.data.turnstileToken });
  if (!gate.ok) return gate.response;
  // Cada intento cuenta en la SESIÓN: altas repetidas desde la misma sesión exigen
  // CAPTCHA desde el segundo intento sin penalizar cuentas de terceros.
  await authFailure(req, { ...gate.refs, accountRef: undefined }, { reason: "ACCOUNT_SIGNUP" });

  const exists = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) return jsonError(409, "Ese correo ya tiene cuenta en S.I.G.T.E. Inicia sesión.");

  const user = await prisma.user.create({
    data: { email, passwordHash: await hashPassword(password), name, phone },
    select: { id: true, email: true, name: true },
  });

  const token = await signToken({
    sub: user.id,
    email: user.email,
    role: "USER",
    name: user.name,
    organizationId: null,
  });
  await setSessionCookie(token, "USER");

  return NextResponse.json({ id: user.id, email: user.email, name: user.name, home: ACCOUNT_HOME }, { status: 201 });
}
