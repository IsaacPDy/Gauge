import type { MetadataRoute } from "next";

// Installed-app metadata. Desktop/mobile installs ignore the SVG favicon and need raster icons:
// "any" icons follow the macOS icon grid (rounded tile with transparent margin), "maskable" is
// full-bleed so the OS can apply its own shape. apple-icon.png covers Safari's Add to Dock/Home Screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Limit Gauge",
    short_name: "Limit Gauge",
    description: "Monitor cloud usage, quotas and projected overages across providers.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone"],
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
