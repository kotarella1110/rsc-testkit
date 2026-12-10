import type { NextConfig } from "next";

const config: NextConfig = {
  cacheComponents: true,
  env: { SITE_NAME: "Example Blog" },
  experimental: { authInterrupts: true, useOffline: true },
  images: { remotePatterns: [{ protocol: "https", hostname: "images.example.com" }] },
};

export default config;
