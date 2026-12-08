import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AmarMap · আমার ম্যাপ",
    short_name: "AmarMap",
    description: "Bangladesh's bilingual map: search, directions and navigation in Bangla and English.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#070b14",
    theme_color: "#070b14",
    lang: "bn",
    categories: ["navigation", "travel", "maps"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
