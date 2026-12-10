import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "S.I.G.T.E.",
    short_name: "S.I.G.T.E.",
    description: "Sistema Inteligente de Gestión de Tránsito y Estacionamiento",
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#004B85",
    icons: [
      {
        src: "/sigte-icono.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
