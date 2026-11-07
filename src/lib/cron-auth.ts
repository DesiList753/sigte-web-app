import { timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { readEnv } from "./env";

/**
 * Autenticación de Vercel Cron (Fase 10): `Authorization: Bearer ${CRON_SECRET}`,
 * comparado en tiempo constante. Sin CRON_SECRET configurado, falla cerrado.
 */
export function isCronRequest(req: NextRequest): boolean {
  const secret = readEnv("CRON_SECRET");
  const header = req.headers.get("authorization") ?? "";
  if (!secret || !header.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
