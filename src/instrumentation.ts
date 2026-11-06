/**
 * Se ejecuta una vez al arrancar el servidor (Next.js). Un despliegue sin
 * alguna clave, con una clave corta o con dos claves iguales falla aquí, en
 * vez de servir tráfico con secretos inválidos (Fase 1).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { assertKeys } = await import("./lib/keys");
  assertKeys();
}
