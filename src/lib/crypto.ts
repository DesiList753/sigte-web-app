import { createHmac } from "crypto";
import { key } from "./keys";

/**
 * Referencia seudónima (RT-04): HMAC-SHA256 con BLIND_INDEX_KEY. Permite
 * correlacionar eventos de un mismo actor, sesión o IP sin guardar el
 * identificador; sin la clave no se puede revertir ni recalcular.
 */
export type PseudonymKind = "actor" | "session" | "ip" | "account" | "device";

export function pseudonymRef(kind: PseudonymKind, value: string): string {
  return createHmac("sha256", key("BLIND_INDEX_KEY")).update(`${kind}:${value}`).digest("hex");
}
