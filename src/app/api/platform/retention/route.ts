import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { parseJson, withPlatform } from "@/lib/api";
import { actorRef } from "@/lib/audit";
import { runRetention } from "@/lib/retention";

export const maxDuration = 60;

const schema = z.strictObject({ dryRun: z.boolean() });

/**
 * Depuración manual (Fase 10). Solo SUPER_ADMIN: la retención es global.
 * `dryRun: true` informa cuánto se borraría sin borrar ni sellar nada.
 */
export const POST = withPlatform(async (req, { session }) => {
  const parsed = await parseJson(req, schema);
  if (!parsed.ok) return parsed.response;
  const result = await runRetention(prisma, {
    dryRun: parsed.data.dryRun,
    budgetMs: maxDuration * 1000 * 0.8,
    actorRef: actorRef(session.sub),
  });
  return NextResponse.json(result);
});
