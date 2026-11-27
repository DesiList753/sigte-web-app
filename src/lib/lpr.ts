import { createHash, randomBytes, timingSafeEqual } from "crypto";
import type { LprDevice } from "@prisma/client";

/**
 * Cámaras LPR (Fase 9, RQ-08 / D4).
 *
 * Clave de dispositivo: `sigte_lpr_<prefijo 8>_<secreto 43>` (256 bits de
 * secreto, base64url). Se muestra una sola vez; en la BD queda el prefijo
 * (búsqueda sin escanear la tabla) y el SHA-256 de la clave completa.
 */
export const LPR_KEY_HEADER = "x-lpr-api-key";
/** Bajo este umbral la captura no se registra: la resuelve el guardia (QR o credencial). */
export const LPR_MIN_CONFIDENCE = 0.85;
/** Intervalo del heartbeat de la cámara. */
export const LPR_HEARTBEAT_MS = 2_000;
/**
 * Sin heartbeat durante más de 3,5 s, el dispositivo está fuera de línea (RQ-08).
 * Combinado con el polling de la PWA cada 1 s (LPR_STATUS_POLL_MS), garantiza
 * una detección y conmutación visual en ≤ 4,5 s incluso medido desde el último
 * latido exitoso (cumpliendo estrictamente el umbral de ≤ 5 s).
 */
export const LPR_OFFLINE_AFTER_MS = 3_500;
/** Intervalo de consulta del estado LPR desde la PWA del guardia. */
export const LPR_STATUS_POLL_MS = 1_000;

const KEY_RE = /^sigte_lpr_([A-Za-z0-9_-]{8})_([A-Za-z0-9_-]{43})$/;

export function hashLprKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function generateLprKey(): { apiKey: string; keyPrefix: string; keyHash: string } {
  const keyPrefix = randomBytes(6).toString("base64url");
  const apiKey = `sigte_lpr_${keyPrefix}_${randomBytes(32).toString("base64url")}`;
  return { apiKey, keyPrefix, keyHash: hashLprKey(apiKey) };
}

/** Prefijo de una clave con formato válido, o null. */
export function lprKeyPrefix(raw: string | null | undefined): string | null {
  const m = raw?.trim().match(KEY_RE);
  return m ? m[1] : null;
}

/** Compara el hash de la clave presentada con el guardado, en tiempo constante. */
export function lprKeyMatches(raw: string, keyHash: string): boolean {
  const a = Buffer.from(hashLprKey(raw.trim()), "hex");
  const b = Buffer.from(keyHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isLprOnline(lastSeenAt: Date | null, now: number = Date.now()): boolean {
  return !!lastSeenAt && now - lastSeenAt.getTime() <= LPR_OFFLINE_AFTER_MS;
}

/** Vista de administración: nunca incluye el hash de la clave. */
export function lprDeviceJSON(d: LprDevice & { block?: { id: string; name: string } | null }, now: number = Date.now()) {
  return {
    id: d.id,
    name: d.name,
    gateLabel: d.gateLabel,
    block: d.block ? { id: d.block.id, name: d.block.name } : null,
    keyPrefix: d.keyPrefix,
    active: d.active && !d.revokedAt,
    revokedAt: d.revokedAt,
    online: !d.revokedAt && isLprOnline(d.lastSeenAt, now),
    lastSeenAt: d.lastSeenAt,
    lastLatencyMs: d.lastLatencyMs,
    createdAt: d.createdAt,
  };
}
