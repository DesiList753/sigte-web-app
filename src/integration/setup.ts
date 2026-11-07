/**
 * La suite de integración escribe en la base: solo se permite contra un
 * Postgres local (laboratorio o servicio de CI), nunca contra Neon.
 */
for (const name of ["DATABASE_URL", "DIRECT_URL"]) {
  const url = process.env[name];
  if (!url) throw new Error(`Falta ${name} para pnpm test:integration`);
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "postgres"].includes(host) && process.env.ALLOW_REMOTE_INTEGRATION !== "true") {
    throw new Error(`${name} apunta a ${host}: la suite de integración solo corre contra un Postgres local`);
  }
}
