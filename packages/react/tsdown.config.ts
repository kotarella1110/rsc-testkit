import { defineConfig } from "tsdown";

export default defineConfig({
  entry: [
    "src/index.tsx",
    "src/plugin.ts",
    "src/server.ts",
    "src/adapter.ts",
    // loaded by absolute path at runtime, not reachable through imports
    "src/internal/rsc/entry.ts",
    "src/internal/worker/setup.ts",
    "src/internal/worker/injected.ts",
  ],
  unbundle: true,
  format: ["esm"],
  platform: "node",
  target: "node22.12",
  tsconfig: "tsconfig.build.json",
  dts: true,
  sourcemap: false,
  fixedExtension: false,
  clean: true,
  exports: false,
  publint: { level: "error" },
  attw: { profile: "esm-only", level: "error" },
});
