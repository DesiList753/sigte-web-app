import { createHash } from "crypto";

/**
 * UUID v4 determinista para fixtures de prueba: el mismo rótulo produce siempre
 * el mismo id, así mocks y expectativas coinciden sin depender de literales.
 */
export function tid(label: string): string {
  const h = createHash("md5").update(label).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
