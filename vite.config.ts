import { defineConfig } from "vite-plus";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  lint: {
    plugins: ["typescript", "react", "import", "vitest", "unicorn"],
    categories: { correctness: "error", suspicious: "warn" },
    options: { typeAware: true, typeCheck: true },
    rules: {
      // JSX uses the automatic runtime
      "react/react-in-jsx-scope": "off",
      // The code reads untyped internals of Vite, plugin-rsc and Next.js in many places (129 assertions)
      "typescript/no-unsafe-type-assertion": "off",
      // Side-effect imports that install runtime globals, assertions, module augmentations and the server-only guard
      "import/no-unassigned-import": [
        "warn",
        {
          allow: [
            "server-only",
            "client-only",
            "@testing-library/jest-dom/vitest",
            "@rsc-testkit/react",
            "**/pluginRscGlobals.ts",
            "**/injected.ts",
            "**/augment.ts",
          ],
        },
      ],
    },
    overrides: [
      {
        // Vite and Vitest plugin hooks return undefined to leave a module or an environment to other plugins
        files: [
          "packages/react/src/internal/main/clientTransforms.ts",
          "packages/react/src/internal/main/rscServer.ts",
          "packages/react/src/internal/main/lazyBarrel.ts",
          "packages/next/src/plugin.ts",
          "packages/react/src/__tests__/helpers.ts",
          "packages/react/src/__tests__/vitest.node-modules.config.mts",
          "packages/react/src/internal/unstable/vite.upstream.test.ts",
        ],
        rules: { "typescript/consistent-return": "off" },
      },
      {
        files: ["packages/*/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["vite-plus", "vite-plus/*"],
                  message:
                    "Import from vite and vitest directly so the packages keep working with upstream Vite and Vitest.",
                },
              ],
            },
          ],
        },
      },
    ],
  },
  fmt: {
    ignorePatterns: ["**/CHANGELOG.md", "pnpm-lock.yaml"],
  },
});
