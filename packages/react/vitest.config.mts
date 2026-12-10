import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      "./src/__tests__/vitest.config.mts",
      "./src/__tests__/vitest.isolation.config.mts",
      "./src/__tests__/vitest.internal.config.mts",
      "./src/__tests__/vitest.node-modules.config.mts",
      "./src/__tests__/vitest.upstream.config.mts",
    ],
  },
});
