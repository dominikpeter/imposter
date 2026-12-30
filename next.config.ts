import { readFileSync } from "node:fs";
import type { NextConfig } from "next";

// ponytail: no script-src CSP; Next's inline bootstrap scripts need per-request nonces (dynamic rendering). Add if we ever render user HTML.
const security = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  // camera only for the QR scanner on our own pages
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), browsing-topics=()" },
];

const nextConfig: NextConfig = {
  devIndicators: false, // no dev-mode badge: it overlaps the bottom buttons on a phone
  poweredByHeader: false,
  env: { NEXT_PUBLIC_VERSION: JSON.parse(readFileSync("package.json", "utf8")).version }, // shown in Settings
  distDir: process.env.NEXT_DIST_DIR ?? ".next", // e2e builds into .next-e2e so it can run next to `just dev`
  headers: async () => [
    { source: "/:path*", headers: security },
    // the service worker must never come from a cache, or updates would never reach installed apps
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    { source: "/icon-192.png", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    { source: "/icon-512.png", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    { source: "/icon-maskable-512.png", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
  ],
};

export default nextConfig;
