import type { NextConfig } from "next";

// "use cache", cacheLife() and cacheTag() need cacheComponents, which the main test app leaves off
const nextConfig: NextConfig = {
  cacheComponents: true,
  cacheLife: { short: { stale: 1, revalidate: 2, expire: 3 } },
};

export default nextConfig;
