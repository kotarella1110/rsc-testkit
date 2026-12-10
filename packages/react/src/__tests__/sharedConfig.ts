import path from "node:path";
import react from "@vitejs/plugin-react";
import type { ViteUserConfig } from "vitest/config";

const src = path.resolve(import.meta.dirname, "..");

export const packageRoot = path.resolve(import.meta.dirname, "../..");

export const sharedConfig = {
  root: packageRoot,
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: /^@rsc-testkit\/react$/,
        replacement: path.join(src, "index.tsx"),
      },
      {
        find: /^@rsc-testkit\/react\/(plugin|server|adapter)$/,
        replacement: path.join(src, "$1.ts"),
      },
    ],
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: [path.join(import.meta.dirname, "setup.ts")],
  },
} satisfies ViteUserConfig;
