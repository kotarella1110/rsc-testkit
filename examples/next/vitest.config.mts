import { nextAdapter } from "@rsc-testkit/next/plugin";
import { rscTestkit } from "@rsc-testkit/react/plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react(), rscTestkit({ adapters: [nextAdapter()] })],
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.tsx"],
    setupFiles: ["tests/setup.ts"],
    // Like next dev, <Link> and router.prefetch() do not fetch prefetches
    env: { NODE_ENV: "development" },
  },
});
