import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/lib/api";
import { isCronRequest } from "@/lib/cron-auth";
import { runRetention } from "@/lib/retention";

// Duración máxima de la función; el bucle se corta al ~80 % y continúa al día siguiente.
export const maxDuration = 60;

/** Depuración diaria (Fase 10, RT-05). La invoca Vercel Cron (vercel.json). */
export async function GET(req: NextRequest) {
  if (!isCronRequest(req)) return jsonError(401, "No autorizado");
  const result = await runRetention(prisma, { budgetMs: maxDuration * 1000 * 0.8 });
  return NextResponse.json(result);
}
