"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Cloudflare Turnstile (Fase 8, D3). Render explícito: solo se monta después
 * de que el servidor responde CAPTCHA_REQUIRED, así que un login sin fallos
 * previos no carga ningún script de terceros.
 */
type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<void> | null = null;

function loadScript() {
  if (window.turnstile) return Promise.resolve();
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => {
        loading = null;
        reject(new Error("No se pudo cargar la verificación"));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

export function Turnstile({ action, onToken }: { action: string; onToken: (token: string | null) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "1x00000000000000000000AA";

  useEffect(() => {
    let id: string | null = null;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !ref.current || !window.turnstile) return;
        id = window.turnstile.render(ref.current, {
          sitekey: siteKey,
          action,
          callback: (t: string) => onToken(t),
          "expired-callback": () => onToken(null),
          "error-callback": () => onToken(null),
        });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [action, siteKey, onToken]);

  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div ref={ref} />
      {failed && (
        <span className="field-hint" style={{ color: "var(--no-700)" }}>
          No se pudo cargar la verificación. Revisa tu conexión y vuelve a intentarlo.
        </span>
      )}
    </div>
  );
}

/**
 * Estado del desafío para un formulario: `required` se activa cuando el
 * servidor lo pide; el token es de un solo uso, así que tras cada envío se
 * descarta y el widget se vuelve a montar (`key`).
 */
export function useCaptcha() {
  const [required, setRequired] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [key, setKey] = useState(0);
  const onToken = useCallback((t: string | null) => setToken(t), []);

  /** Lee la respuesta del servidor; devuelve true si ahora se exige el desafío. */
  const observe = useCallback((data: { code?: string; captchaRequired?: boolean } | null) => {
    const needs = !!data && (data.code === "CAPTCHA_REQUIRED" || data.captchaRequired === true);
    if (needs) setRequired(true);
    setToken(null);
    setKey((k) => k + 1);
    return needs;
  }, []);

  return { required, token, key, onToken, observe, payload: token ? { turnstileToken: token } : {} };
}
