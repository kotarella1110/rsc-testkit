import fs from "node:fs";
import path from "node:path";
import { defineConfig, mergeConfig } from "vitest/config";
import { rscTestkit } from "../plugin.ts";
import { sharedConfig } from "./sharedConfig.ts";

// node_modules is not committed, so the fixture packages are copied in before the run.
// src/node_modules is an ancestor of every test file, so the fixtures next to the tests can import them
fs.cpSync(
  path.join(import.meta.dirname, "packages"),
  path.join(import.meta.dirname, "../node_modules"),
  { recursive: true },
);

export default defineConfig(
  mergeConfig(sharedConfig, {
    plugins: [
      rscTestkit({
        server: {
          lazyBarrel: true,
          plugins: () => [
            {
              name: "test:no-external",
              configEnvironment(name: string) {
                if (name === "rsc")
                  return {
                    resolve: {
                      noExternal: [
                        "fake-ui",
                        "fake-consumer",
                        "fake-client-ui",
                        "fake-client-lib",
                        "fake-barrel",
                      ],
                    },
                  };
              },
            },
          ],
        },
      }),
    ],
    test: { name: "node-modules", include: ["src/**/*.node-modules.test.tsx"] },
  }),
);
