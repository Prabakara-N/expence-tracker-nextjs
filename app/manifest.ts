import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Expense Tracker",
    short_name: "Expenses",
    description: "Track spending with AI categories and weekly to yearly insights.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f6fb",
    theme_color: "#312e81",
    icons: [
      { src: "/favicon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/logo192.png", type: "image/png", sizes: "192x192" },
      { src: "/logo512.png", type: "image/png", sizes: "512x512", purpose: "maskable" },
    ],
  };
}
