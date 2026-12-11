import path from "node:path";
import { defineConfig, mergeConfig } from "vitest/config";
import { rscTestkit } from "../react/src/plugin.ts";
import { nextAdapter } from "./src/plugin.ts";
import { sharedConfig } from "./src/__tests__/sharedConfig.ts";

function project(
  name: string,
  dir: string,
  include: string[],
  exclude: string[] = [],
  server: { lazyBarrel?: boolean } = {},
) {
  return mergeConfig(sharedConfig, {
    plugins: [
      rscTestkit({
        adapters: [nextAdapter({ dir: path.join(import.meta.dirname, "src/__tests__", dir) })],
        server,
      }),
    ],
    test: {
      name,
      include,
      exclude: ["**/node_modules/**", ...exclude],
      // Like next dev, router.prefetch() does not fetch anything
      env: { NODE_ENV: "development" },
    },
  });
}

export default defineConfig({
  test: {
    projects: [
      project(
        "next",
        "app",
        ["src/**/*.test.{ts,tsx}"],
        ["src/**/*.{cache-components,no-lazy-barrel}.test.tsx"],
      ),
      project("cache-components", "cache-components-app", ["src/**/*.cache-components.test.tsx"]),
      project("no-lazy-barrel", "app", ["src/**/*.no-lazy-barrel.test.tsx"], [], {
        lazyBarrel: false,
      }),
    ],
  },
});
