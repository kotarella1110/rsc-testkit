import { defineConfig, mergeConfig } from "vitest/config";
import { rscTestkit } from "../plugin.ts";
import { sharedConfig } from "./sharedConfig.ts";

// Checks the unexported conventions of Vite, Vitest and @vitejs/plugin-rsc that src/internal/unstable relies on.
// scripts/check-upstream.ts runs it against other versions of those packages
export default defineConfig(
  mergeConfig(sharedConfig, {
    plugins: [rscTestkit()],
    test: {
      name: "upstream",
      include: ["src/**/*.upstream.test.{ts,tsx}"],
      testTimeout: 60_000,
      // The pre-bundling directory is shared, so servers of different files must not rebuild it at the same time
      fileParallelism: false,
    },
  }),
);
