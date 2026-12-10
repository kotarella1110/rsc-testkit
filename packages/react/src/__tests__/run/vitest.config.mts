import { defineConfig, mergeConfig } from "vitest/config";
import { rscTestkit } from "../../plugin.ts";
import { testAdapter } from "../adapter/index.ts";
import { sharedConfig } from "../sharedConfig.ts";

// Run by transformCache.test.ts in a separate Vitest process with a cache directory per test
export default defineConfig(
  mergeConfig(sharedConfig, {
    plugins: [
      rscTestkit({
        server: { setupFiles: ["src/__tests__/rscSetup.ts"] },
        adapters: [testAdapter()],
      }),
    ],
    test: {
      name: "internal-run",
      include: ["src/internal/rsc/action.test.tsx"],
      fsModuleCachePath: process.env.RSC_TESTKIT_CACHE_TEST_DIR,
    },
  }),
);
