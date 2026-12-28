import type { NextConfig } from "next";

// Deliberately no script-src/img-src/frame-src restrictions: reCAPTCHA
// Enterprise, OpenStreetMap tiles and Instagram images must keep loading.
// These headers only limit framing, base/form targets, plugins and the
// referrer, which none of those integrations need.
const publicHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig: NextConfig = {
  headers() {
    // Later entries win for repeated keys, so the stricter private rules
    // are listed after the public ones they override.
    return [
      { source: "/:path*", headers: publicHeaders },
      {
        source: "/api/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/admin/:path*",
        headers: [
          { key: "Cache-Control", value: "private, no-store" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
  serverExternalPackages: ["cities.json"],
  outputFileTracingExcludes: {
    "/*": ["./.data/**/*", "./.env.local"],
    "next-server": ["./.data/**/*", "./.env.local"],
  },
  experimental: {
    agentFeedback: true,
    serverActions: { bodySizeLimit: "4mb" },
  },
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    // Fewer optimizer widths: every generated variant downloads the stored
    // original once, and imported photos are at most ~1440px wide, so
    // 750/2048/3840 only ever cost extra storage egress. Thumbnails use
    // imageSizes (64-256) via their sizes prop.
    deviceSizes: [640, 828, 1080, 1200, 1920],
    imageSizes: [64, 96, 128, 256, 384],
    // Optimized variants of immutable photo URLs stay cached for 30 days
    // instead of re-downloading the original every few hours.
    minimumCacheTTL: 2592000,
    // The default hero is served from /api/photos/...; allow the optimizer
    // to resize it instead of sending the full JPEG to every visitor.
    localPatterns: [{ pathname: "/api/photos/**", search: "" }],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.vercel-storage.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
        port: "",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
