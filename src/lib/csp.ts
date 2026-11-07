/**
 * Content-Security-Policy con nonce por petición (Fase 11, RT-08). La genera
 * proxy.ts para cada página; Next aplica el nonce a sus scripts y el layout se
 * lo pasa a next-themes (script inline anti-parpadeo). Con 'strict-dynamic',
 * los scripts que carga un script con nonce (Turnstile) también se permiten.
 *
 * Se publica primero en modo Report-Only; `CSP_ENFORCE=true` la vuelve
 * bloqueante una vez revisados los reportes.
 */
export const NONCE_HEADER = "x-nonce";

export function cspHeaderName(enforce = process.env.CSP_ENFORCE === "true") {
  return enforce ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only";
}

export function buildCsp(nonce: string, dev = process.env.NODE_ENV !== "production"): string {
  const turnstile = "https://challenges.cloudflare.com";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' ${turnstile}${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Los logos de organización pueden ser URL externas (https).
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob:",
    `frame-src ${turnstile}`,
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

export function newNonce(): string {
  return btoa(crypto.randomUUID());
}
