import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION } from "@/lib/seo";

// The web app manifest (/manifest.webmanifest): what a phone needs to install Snagzo on the home screen.
// Icons come from scripts/make-app-icons.mjs. Screenshots show in Android's install sheet; retake them when the
// home page changes a lot (phone 485 x 915, desktop 1280 x 800, WebP).
export const dynamic = "force-static";

export const APP_SCREENSHOTS = [
  { src: "/screenshots/phone-home.webp", sizes: "485x915", form_factor: "narrow", label: "Snagzo home: branded clothes with one small flaw" },
  { src: "/screenshots/phone-product.webp", sizes: "485x915", form_factor: "narrow", label: "Every flaw marked and measured before you buy" },
  { src: "/screenshots/desktop-home.webp", sizes: "1280x800", form_factor: "wide", label: "Snagzo home on a computer" },
] as const;

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Snagzo",
    short_name: "Snagzo",
    description: SITE_DESCRIPTION,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0D100E",
    theme_color: "#0D100E",
    lang: "en-IN",
    dir: "ltr",
    categories: ["shopping", "lifestyle"],
    prefer_related_applications: false,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    screenshots: APP_SCREENSHOTS.map((s) => ({ ...s, type: "image/webp" })),
    shortcuts: [
      { name: "Shop all brands", short_name: "Shop", url: "/shop", icons: [{ src: "/icons/icon-96.png", sizes: "96x96", type: "image/png" }] },
      { name: "Offers and codes", short_name: "Offers", url: "/offers", icons: [{ src: "/icons/icon-96.png", sizes: "96x96", type: "image/png" }] },
      { name: "Track my order", short_name: "My order", url: "/order", icons: [{ src: "/icons/icon-96.png", sizes: "96x96", type: "image/png" }] },
    ],
  };
}
