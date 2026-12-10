import { readEnv, requireKey, requireSecret } from "./env";

/**
 * Claves de la plataforma, cada una con un único propósito (ajustes §2.2.3):
 * comprometer una no compromete las demás. Se cargan una vez por proceso.
 */
type KeyName = "QR_SECRET" | "DATA_ENCRYPTION_KEY" | "BLIND_INDEX_KEY" | "AUDIT_HMAC_KEY" | "ANON_COOKIE_KEY";

const cache = new Map<KeyName, Buffer>();

export function key(name: KeyName): Buffer {
  let value = cache.get(name);
  if (!value) {
    value = requireKey(name);
    cache.set(name, value);
  }
  return value;
}

/** Identificador de la clave AES activa (rotación, Fase 5). */
export function dataKeyId(): string {
  return readEnv("DATA_ENCRYPTION_KEY_ID") ?? "k1";
}

/**
 * Claves AES por id, para descifrar valores escritos con una clave anterior
 * durante una rotación. `DATA_ENCRYPTION_KEY_<ID>` (en mayúsculas) define claves
 * adicionales; la activa es `DATA_ENCRYPTION_KEY`.
 */
export function dataKeyFor(keyId: string): Buffer | null {
  if (keyId === dataKeyId()) return key("DATA_ENCRYPTION_KEY");
  const name = `DATA_ENCRYPTION_KEY_${keyId.toUpperCase()}`;
  return readEnv(name) ? requireKey(name) : null;
}

const ALL: KeyName[] = ["QR_SECRET", "DATA_ENCRYPTION_KEY", "BLIND_INDEX_KEY", "AUDIT_HMAC_KEY", "ANON_COOKIE_KEY"];

/**
 * Validación de arranque: todas las claves existen, tienen ≥ 32 bytes y son
 * distintas entre sí y del secreto de sesión. Se invoca desde instrumentation.ts.
 */
export function assertKeys(): void {
  const values: [string, string][] = ALL.map((name) => [name, key(name).toString("hex")]);
  const jwtSecret = requireSecret("JWT_SECRET", "dev-only-secret-replace");
  if ((readEnv("JWT_SECRET") || process.env.NODE_ENV === "production") && Buffer.byteLength(jwtSecret, "utf8") < 32) {
    throw new Error("JWT_SECRET debe tener al menos 32 bytes (256 bits)");
  }
  values.push(["JWT_SECRET", Buffer.from(jwtSecret).toString("hex")]);
  const seen = new Map<string, string>();
  for (const [name, hex] of values) {
    const other = seen.get(hex);
    if (other) throw new Error(`${name} y ${other} no pueden tener el mismo valor`);
    seen.set(hex, name);
  }
}
