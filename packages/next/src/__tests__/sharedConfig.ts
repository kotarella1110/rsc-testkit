import path from "node:path";
import react from "@vitejs/plugin-react";
import type { ViteUserConfig } from "vitest/config";

export const packageRoot = path.resolve(import.meta.dirname, "../..");
const src = path.join(packageRoot, "src");
const coreSrc = path.resolve(packageRoot, "../react/src");

export const sharedConfig = {
  root: packageRoot,
  plugins: [react()],
  // @rsc-testkit/react lives outside the root. Allow the test side to read it as it would from node_modules
  server: { fs: { allow: [packageRoot, path.dirname(coreSrc)] } },
  resolve: {
    alias: [
      {
        find: /^@rsc-testkit\/react$/,
        replacement: path.join(coreSrc, "index.tsx"),
      },
      {
        find: /^@rsc-testkit\/react\/(plugin|server|adapter)$/,
        replacement: path.join(coreSrc, "$1.ts"),
      },
      {
        find: /^@rsc-testkit\/next$/,
        replacement: path.join(src, "index.ts"),
      },
      {
        find: /^@rsc-testkit\/next\/plugin$/,
        replacement: path.join(src, "plugin.ts"),
      },
      {
        find: /^@rsc-testkit\/next\/metadata$/,
        replacement: path.join(src, "metadata.tsx"),
      },
    ],
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: [path.join(import.meta.dirname, "setup.ts")],
  },
} satisfies ViteUserConfig;
