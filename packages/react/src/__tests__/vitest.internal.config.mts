import { defineConfig } from "vitest/config";
import { packageRoot } from "./sharedConfig.ts";

export default defineConfig({
  root: packageRoot,
  test: {
    name: "internal",
    include: ["src/**/*.test.ts"],
    exclude: ["**/node_modules/**", "src/**/*.{isolation,node-modules,upstream}.test.{ts,tsx}"],
    environment: "node",
    testTimeout: 60_000,
    // The pre-bundling directory is shared, so servers of different files must not rebuild it at the same time
    fileParallelism: false,
  },
});
