import { defineConfig, mergeConfig } from "vitest/config";
import { rscTestkit } from "../plugin.ts";
import { testAdapter } from "./adapter/index.ts";
import { sharedConfig } from "./sharedConfig.ts";

export default defineConfig(
  mergeConfig(sharedConfig, {
    plugins: [
      rscTestkit({
        server: {
          setupFiles: ["src/__tests__/rscSetup.ts"],
          define: { RSC_TESTKIT_DEFINE_SIDE: JSON.stringify("server") },
        },
        adapters: [testAdapter()],
      }),
    ],
    define: {
      RSC_TESTKIT_DEFINE_BOTH: JSON.stringify("config"),
      RSC_TESTKIT_DEFINE_SIDE: JSON.stringify("config"),
    },
    test: {
      name: "default",
      env: { RSC_TESTKIT_TEST_ENV: "from test.env" },
      include: ["src/**/*.test.tsx"],
      exclude: ["**/node_modules/**", "src/**/*.{isolation,node-modules,upstream}.test.{ts,tsx}"],
    },
  }),
);
