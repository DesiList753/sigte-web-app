import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/api";
import { isLprOnline } from "@/lib/lpr";
import { securityEventFrom } from "@/lib/security-events";

/**
 * Estado de las cámaras LPR para la caseta (Fase 9, RQ-08). La PWA del guardia
 * lo consulta cada 1 s: sin heartbeat durante más de 3,5 s, el dispositivo está
 * fuera de línea y la caseta pasa a QR o credencial (peor caso ≤ 4,5 s < 5 s).
 * La caída genera LPR_OFFLINE una sola vez (actualización condicional).
 */
export const GET = withTenant(
  async (req, { session }) => {
    const organizationId = session.organizationId;
    const devices = await prisma.lprDevice.findMany({
      where: { organizationId, active: true, revokedAt: null },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, gateLabel: true, online: true, lastSeenAt: true },
    });
    const now = Date.now();
    const result = [];
    for (const d of devices) {
      const online = isLprOnline(d.lastSeenAt, now);
      if (d.online && !online) {
        const flipped = await prisma.lprDevice.updateMany({ where: { id: d.id, online: true }, data: { online: false } });
        if (flipped.count === 1) {
          await securityEventFrom(req, { type: "LPR_OFFLINE", organizationId, userId: d.id, detail: { deviceId: d.id } });
        }
      }
      result.push({ id: d.id, name: d.name, gateLabel: d.gateLabel, online, lastSeenAt: d.lastSeenAt });
    }
    return NextResponse.json({ devices: result, offline: result.filter((d) => !d.online).length });
  },
  { roles: ["GUARD", "ADMIN"], feature: "LPR" }
);
