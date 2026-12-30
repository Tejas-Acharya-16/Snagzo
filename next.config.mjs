import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";

// Security headers. The site loads nothing from other origins (fonts are self-hosted),
// so the policy can stay tight. 'unsafe-inline' is needed for the inline bootstrap
// scripts Next.js emits; moving to nonces is on the roadmap.
// Razorpay Checkout runs in a frame from Razorpay; only these Razorpay hosts are allowed, nothing else.
const RZP = "https://checkout.razorpay.com https://api.razorpay.com";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://checkout.razorpay.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://cdn.razorpay.com",
  "font-src 'self'",
  `connect-src 'self' ${RZP} https://lumberjack.razorpay.com`,
  `frame-src ${RZP}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

if (process.env.NEXT_PUBLIC_SNAGZO_TEST === "1" && (process.env.CF_PAGES || process.env.WORKERS_CI || process.env.CI_DEPLOY)) {
  throw new Error("NEXT_PUBLIC_SNAGZO_TEST must never be set on a deploy: it opens fake payments with sample pieces.");
}

const preview = process.env.NEXT_PUBLIC_SNAGZO_PREVIEW === "1";

// Which banner pictures exist (public/look/*). Found here, at build time, because the live site runs on
// Cloudflare Workers, which has no file system: looking for the files while a page renders there always
// failed, so every banner fell back to its drawing. src/lib/looks.ts reads this list.
const LOOKS = existsSync("public/look")
  ? readdirSync("public/look").filter((f) => /^(hero|men|women|quality)(-800)?\.(webp|jpg|png)$/.test(f)).sort().join(",")
  : "";

// Stamped into /sw.js so every deploy ships a new service worker version (src/lib/pwa/serviceWorker.ts).
// Workers Builds and GitHub Actions give the commit; a local build uses the time.
const BUILD = (process.env.WORKERS_CI_COMMIT_SHA || process.env.GITHUB_SHA || "").slice(0, 10) || Date.now().toString(36);

// The catalogue's version: the same first 12 hex of SHA-256 over products.json that the Java Commerce Core reports,
// so the quote shadow compares answers only when both sides priced from the same catalogue.
const CATALOG_VERSION = createHash("sha256").update(readFileSync("src/data/products.json")).digest("hex").slice(0, 12);

/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The preview is plain files (npm run preview:static): no server, no API, no headers.
  ...(preview ? { output: "export", trailingSlash: true } : {}),
  // Claude artifact preview only: a placeholder base path that scripts/make-preview.mjs swaps for the real one at run time
  ...(preview && process.env.SNAGZO_PREVIEW_BASE ? { basePath: process.env.SNAGZO_PREVIEW_BASE } : {}),
  env: { SNAGZO_LOOKS: LOOKS, SNAGZO_BUILD: BUILD, SNAGZO_CATALOG_VERSION: CATALOG_VERSION },
  poweredByHeader: false,
  reactStrictMode: true,
  // the guide moved when the owner dropped the words "factory second" (27 Dec 2026); old links still land on it
  async redirects() {
    return [{ source: "/factory-seconds", destination: "/small-flaw", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self \"https://api.razorpay.com\")" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

// Static files cannot set headers; the preview host applies its own policy.
if (preview) { delete nextConfig.headers; delete nextConfig.redirects; }

export default nextConfig;
