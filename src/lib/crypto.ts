import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";
import { dataKeyFor, dataKeyId, key } from "./keys";

/** Etiqueta GCM completa (128 bits). */
const TAG_BYTES = 16;

/**
 * Cifrado de campo (RT-04 / RQ-10, Fase 5).
 *
 * Formato almacenado: "v1:<keyId>:<iv b64url>:<ciphertext b64url>:<tag b64url>"
 *   - AES-256-GCM, IV aleatorio de 12 bytes por valor y tag de 16 bytes.
 *   - AAD que liga el texto cifrado a su fila y campo ("vehicle:<id>:plate"):
 *     copiar el valor a otra fila hace fallar el descifrado.
 *   - keyId permite rotar la clave (DATA_ENCRYPTION_KEY_ID).
 */
export function encryptField(plaintext: string, aad: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("DATA_ENCRYPTION_KEY").subarray(0, 32), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", dataKeyId(), iv.toString("base64url"), ct.toString("base64url"), tag.toString("base64url")].join(":");
}

/** Lanza si el valor fue alterado, si la AAD no corresponde o si la clave no está disponible. */
export function decryptField(stored: string, aad: string): string {
  const parts = stored.split(":");
  if (parts.length !== 5 || parts[0] !== "v1") throw new Error("Formato de campo cifrado inválido");
  const [, keyId, iv, ct, tag] = parts;
  const dataKey = dataKeyFor(keyId);
  if (!dataKey) throw new Error(`Clave de cifrado ${keyId} no disponible`);
  // Fase 12 (Semgrep gcm-no-tag-length): exige la etiqueta completa de 16 bytes;
  // sin authTagLength, GCM aceptaría una etiqueta truncada y facilitaría falsificar.
  const authTag = Buffer.from(tag, "base64url");
  if (authTag.length !== TAG_BYTES) throw new Error("Etiqueta de autenticación inválida");
  const decipher = createDecipheriv("aes-256-gcm", dataKey.subarray(0, 32), Buffer.from(iv, "base64url"), { authTagLength: TAG_BYTES });
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(Buffer.from(ct, "base64url")), decipher.final()]).toString("utf8");
}

/** keyId con que se cifró un valor (rotación). */
export function fieldKeyId(stored: string): string | null {
  const parts = stored.split(":");
  return parts.length === 5 ? parts[1] : null;
}

/**
 * Índice ciego determinista: HMAC-SHA256 con una clave secreta (pepper), no
 * una sal. El valor se normaliza antes. Para patentes el ámbito es la
 * organización: la misma patente en dos organizaciones produce índices
 * distintos y no se puede correlacionar entre tenants. El RUT es global
 * (User es global). Con un espacio de valores pequeño (patentes ~10⁷), la
 * irreversibilidad depende por completo del secreto de la clave.
 */
export function blindIndex(kind: "plate" | "rut", normalized: string, scope = ""): string {
  return createHmac("sha256", key("BLIND_INDEX_KEY")).update(`${kind}:${scope}:${normalized}`).digest("hex");
}

/**
 * Referencia seudónima (RT-04): HMAC-SHA256 con BLIND_INDEX_KEY. Permite
 * correlacionar eventos de un mismo actor, sesión o IP sin guardar el
 * identificador; sin la clave no se puede revertir ni recalcular.
 */
export type PseudonymKind = "actor" | "session" | "ip" | "account" | "device";

export function pseudonymRef(kind: PseudonymKind, value: string): string {
  return createHmac("sha256", key("BLIND_INDEX_KEY")).update(`${kind}:${value}`).digest("hex");
}
