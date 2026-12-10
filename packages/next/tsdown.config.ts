import { defineConfig } from "tsdown";

export default defineConfig({
  entry: [
    "src/index.ts",
    "src/plugin.ts",
    "src/metadata.tsx",
    // loaded by absolute path at runtime, not reachable through imports
    "src/cache.ts",
    "src/server.ts",
    "src/clientSetup.ts",
    "src/useCache.ts",
  ],
  unbundle: true,
  format: ["esm"],
  platform: "node",
  target: "node22.15",
  tsconfig: "tsconfig.build.json",
  dts: true,
  sourcemap: false,
  fixedExtension: false,
  clean: true,
  exports: false,
  publint: { level: "error" },
  attw: { profile: "esm-only", level: "error" },
});
