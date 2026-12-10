import { defineConfig, mergeConfig } from "vitest/config";
import { rscTestkit } from "../plugin.ts";
import { sharedConfig } from "./sharedConfig.ts";

export default defineConfig(
  mergeConfig(sharedConfig, {
    plugins: [rscTestkit({ server: { isolation: "test" } })],
    test: { name: "isolate-test", include: ["src/**/*.isolation.test.tsx"] },
  }),
);
