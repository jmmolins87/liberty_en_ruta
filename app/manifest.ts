import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Liberty en ruta — Diario de viajes en autocaravana",
    short_name: "Liberty en ruta",
    description:
      "Recorremos carreteras secundarias, acantilados atlánticos y valles de montaña a bordo de nuestra autocaravana. Cada parada, su luz.",
    lang: "es",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F5FAFF",
    theme_color: "#005284",
    icons: [
      { src: "/favicon.ico", sizes: "any", type: "image/x-icon", purpose: "any" },
    ],
  };
}
