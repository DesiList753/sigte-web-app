import { z } from "zod";

/**
 * Identificadores opacos (RT-04, D5): todas las PK y FK son UUID v4.
 * Un id mal formado debe responder 400 y nunca llegar a Prisma (P2023 → 500).
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** Schema Zod para un identificador recibido en cuerpo, query o parámetro de ruta. */
export const idParam = z.string().regex(UUID_RE, "Identificador inválido");

/** true si la clave de un parámetro de ruta corresponde a un identificador (`id`, `blockId`, …). */
export function isIdKey(key: string): boolean {
  return key === "id" || key.endsWith("Id");
}

/** Devuelve la primera clave de `params` que debería ser UUID y no lo es. */
export function invalidIdParam(params: Record<string, unknown> | undefined): string | null {
  if (!params) return null;
  for (const [key, value] of Object.entries(params)) {
    if (isIdKey(key) && !isUuid(value)) return key;
  }
  return null;
}
