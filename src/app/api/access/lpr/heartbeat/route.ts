import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { validate } from "@/lib/api";
import { withLprDevice } from "@/lib/lpr-auth";
import { securityEventFrom } from "@/lib/security-events";

/**
 * Heartbeat de la cámara LPR (Fase 9, RQ-08), cada 2 s. El estado vive en la
 * BD (`lastSeenAt`): un estado en memoria no se comparte entre instancias
 * serverless. La vuelta a línea genera LPR_ONLINE una sola vez.
 */
const heartbeatSchema = z.strictObject({ latencyMs: z.number().int().min(0).max(60_000).optional() });

export const POST = withLprDevice(async (req: NextRequest, { device, organizationId }) => {
  const raw = await req.json().catch(() => ({}));
  const parsed = validate(raw ?? {}, heartbeatSchema);
  if (!parsed.ok) return parsed.response;

  await prisma.lprDevice.update({
    where: { id: device.id },
    data: { lastSeenAt: new Date(), lastLatencyMs: parsed.data.latencyMs ?? null },
  });
  if (!device.online) {
    // Condicional: con heartbeats concurrentes solo uno registra la transición.
    const flipped = await prisma.lprDevice.updateMany({ where: { id: device.id, online: false }, data: { online: true } });
    if (flipped.count === 1) {
      await securityEventFrom(req, { type: "LPR_ONLINE", organizationId, userId: device.id, detail: { deviceId: device.id } });
    }
  }
  return NextResponse.json({ ok: true });
}, { rateLimit: "LPR_HEARTBEAT" });
