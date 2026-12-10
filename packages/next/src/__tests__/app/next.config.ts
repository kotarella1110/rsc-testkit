import type { NextConfig } from "next";

// Passed as the dir of nextAdapter() to check that the adapter reads next.config
const nextConfig: NextConfig = {
  env: { CONFIG_GREETING: "from next.config" },
  experimental: { authInterrupts: true, useOffline: true },
  images: { deviceSizes: [320], imageSizes: [111] },
};

// eslint-disable-next-line import/no-default-export -- Next.js reads the default export of next.config
export default nextConfig;
