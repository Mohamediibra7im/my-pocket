import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "My Pocket",
    short_name: "My Pocket",
    description: "A budget app that reads your bank SMS. Your data stays on your phone.",
    start_url: "/en",
    display: "standalone",
    background_color: "#151311",
    theme_color: "#151311",
    lang: "ar",
    dir: "rtl",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
