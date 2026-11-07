import { createHash } from "crypto";

function isProduction() {
  return process.env.NODE_ENV === "production";
}

/** Valor de una variable de entorno; las cadenas vacías o solo espacios cuentan como ausentes. */
export function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

/**
 * Lee un secreto de entorno. En producción, nunca cae a un valor por
 * defecto: si falta, revienta en vez de firmar JWT/QR con un secreto
 * predecible y conocido (visible en este mismo código).
 */
export function requireSecret(name: string, devFallback: string): string {
  const value = readEnv(name);
  if (value) return value;
  if (isProduction()) {
    throw new Error(
      `Falta la variable de entorno ${name} en producción. No se usa ningún valor por defecto por seguridad.`
    );
  }
  return devFallback;
}

/**
 * Lee una clave criptográfica en hex o base64 y exige al menos `bytes` bytes.
 * Fuera de producción, si falta, deriva una clave determinista por nombre
 * (solo para desarrollo y pruebas; nunca se usa en producción).
 */
export function requireKey(name: string, opts: { bytes: number } = { bytes: 32 }): Buffer {
  const raw = readEnv(name);
  if (!raw) {
    if (isProduction()) throw new Error(`Falta la variable de entorno ${name} en producción.`);
    return createHash("sha256").update(`dev-only:${name}`).digest();
  }
  const buf = /^[0-9a-f]+$/i.test(raw) && raw.length % 2 === 0 ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (buf.length < opts.bytes) throw new Error(`${name} debe tener al menos ${opts.bytes} bytes`);
  return buf;
}

/**
 * Fase 11 (RT-08): en producción, las conexiones a la base exigen TLS
 * (sslmode=require o verify-*). Sin esto, el driver podría conectarse en claro.
 */
export function assertDatabaseTls(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV !== "production") return;
  for (const name of ["DATABASE_URL", "DIRECT_URL"]) {
    const url = env[name]?.trim();
    if (!url) continue;
    const mode = new URL(url).searchParams.get("sslmode");
    if (!mode || !["require", "verify-ca", "verify-full"].includes(mode)) {
      throw new Error(`${name} debe usar sslmode=require (o verify-full) en producción`);
    }
  }
}
