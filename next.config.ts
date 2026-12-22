import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
