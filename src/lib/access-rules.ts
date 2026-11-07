import type { ParkingBlock } from "@prisma/client";
import { prisma } from "./prisma";
import { findBlockingEventForBlock } from "./events";

/**
 * Reglas de bloque de un acceso, compartidas por el registro del guardia
 * (`POST /api/access`) y la cámara LPR (`POST /api/access/lpr`, Fase 9):
 * bloque de la organización y no archivado; en los ingresos, además, ingreso
 * activo, sin evento que lo cierre y con cupo.
 */
export type BlockCheck =
  | { ok: true; block: ParkingBlock | null }
  | { ok: false; status: 404 | 409; reason: "BLOQUE_NO_ENCONTRADO" | "BLOQUE_CERRADO" | "BLOQUE_LLENO"; message: string };

export async function checkAccessBlock(
  organizationId: string,
  direction: "IN" | "OUT",
  requestedBlockId: string | null
): Promise<BlockCheck> {
  let blockId = requestedBlockId;
  if (direction === "IN" && !blockId) {
    const org = await prisma.organization.findUnique({ where: { id: organizationId }, select: { defaultBlockId: true } });
    blockId = org?.defaultBlockId ?? null;
  }
  if (!blockId) return { ok: true, block: null };

  const block = await prisma.parkingBlock.findFirst({ where: { id: blockId, organizationId, archivedAt: null } });
  if (!block) return { ok: false, status: 404, reason: "BLOQUE_NO_ENCONTRADO", message: "Bloque no encontrado" };
  if (direction === "IN") {
    if (block.active === false) {
      return { ok: false, status: 409, reason: "BLOQUE_CERRADO", message: `El bloque ${block.name} tiene el ingreso desactivado` };
    }
    const blockingEvent = await findBlockingEventForBlock(organizationId, block.id);
    if (blockingEvent) {
      return { ok: false, status: 409, reason: "BLOQUE_CERRADO", message: `Ingreso cerrado en ${block.name} por evento: ${blockingEvent.title}` };
    }
    const occupied = await prisma.vehicle.count({ where: { currentBlockId: block.id } });
    if (occupied >= block.capacity) {
      return { ok: false, status: 409, reason: "BLOQUE_LLENO", message: `Bloque ${block.name} lleno (${occupied}/${block.capacity})` };
    }
  }
  return { ok: true, block };
}
