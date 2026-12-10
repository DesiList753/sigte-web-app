import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Solo en `next dev`: permite abrir la app desde otro dispositivo de la red
  // local (p. ej. el teléfono en http://192.168.x.x:3000). Sin esto, Next
  // bloquea los recursos de desarrollo y la página no hidrata.
  allowedDevOrigins: ["192.168.*.*"],

  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          // Fase 11 (RT-08): `preload` solo tiene efecto al registrar el dominio en
          // hstspreload.org, paso que se da tras confirmar HTTPS en todos los subdominios.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default nextConfig;
