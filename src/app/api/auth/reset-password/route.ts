import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { jsonError, parseJson } from "@/lib/api";
import { hashResetToken } from "@/lib/passwordReset";
import { authFailure, authGate, authSuccess } from "@/lib/auth-gate";

const schema = z.object({
  token: z.string().min(1),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres"),
  turnstileToken: z.string().max(2048).optional(),
});

export async function POST(req: NextRequest) {
  const parsed = await parseJson(req, schema);
  if (!parsed.ok) return parsed.response;

  const { token, password, turnstileToken } = parsed.data;
  const gate = await authGate(req, { action: "reset", turnstileToken });
  if (!gate.ok) return gate.response;
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashResetToken(token) },
  });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    // Probar tokens al azar suma fallos y termina exigiendo CAPTCHA.
    const failure = await authFailure(req, gate.refs, { reason: "BAD_RESET_TOKEN" });
    return jsonError(400, "Enlace inválido o expirado", { captchaRequired: failure.captchaRequired });
  }

  const passwordHash = await hashPassword(password);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
  ]);

  await authSuccess(gate.refs);
  return NextResponse.json({ message: "Contraseña actualizada. Ya puedes iniciar sesión." });
}
