# Configuration of @rsc-testkit/react

## Minimal config (no adapter)

```ts
// vitest.config.mts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { rscTestkit } from "@rsc-testkit/react/plugin";

export default defineConfig({
  plugins: [react(), rscTestkit()],
  test: { environment: "jsdom" },
});
```

TypeScript needs 5.3 or later, with `module` set to `esnext` or `preserve` (with `moduleResolution: "bundler"`) or `nodenext`, so that `with { env: "react-server" }` (import attributes) type checks.

## Vite+

Projects on [Vite+](https://viteplus.dev) can run the tests with `vp test`. Use `defineConfig` from `vite-plus` with the same `plugins` and `test` options, and import test APIs from `vite-plus/test`. Tested with `vite-plus` 1.10.0 in the layout `vp migrate` creates (`vite` aliased to `@voidzero-dev/vite-plus-core` for every dependency and the `vitest` version that `vite-plus` bundles).

## Options

| Option              | Default                  | Description                                                                                                                                                  |
| ------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `adapters`          | `[]`                     | Adds framework-specific behavior (see [Writing an adapter](adapters.md))                                                                                     |
| `server.setupFiles` | `[]`                     | Files loaded on the server side before rendering. Loaded again whenever server modules are re-evaluated                                                      |
| `server.isolation`  | `"file"`                 | Unit of re-evaluating server modules. `"test"` re-evaluates them for every test                                                                              |
| `server.plugins`    | none                     | A function that returns plugins added to the server-side Vite. The `plugins` of your config are not passed to the server side, so add the ones it needs here |
| `server.resolve`    | none                     | Added to the server-side `resolve`. Accepts `alias`, `conditions`, `dedupe` and `external`                                                                   |
| `server.define`     | none                     | Added to the server-side `define`                                                                                                                            |
| `transformCache`    | Vitest's `fsModuleCache` | Saves server-side transform results to disk and reuses them on the next start (see [Transform cache](#transform-cache)). `false` turns it off                |

Only `root`, `mode`, `resolve.alias`, `envDir`, `envPrefix`, the JSX options (`oxc.jsx`) and `define` are passed on to the server side.

## define and test.env

`define` of the Vitest (Vite) config applies to both the test side and the server side. Use `server.define` to give the server side a different value, for example `process.env.NEXT_RUNTIME` set to `"nodejs"` on the server side only, or a `__SERVER__` flag of your own. Environment variables read at run time need no define: the server side runs in the same process, so `test.env` applies to it as is.

`server.plugins` takes a function rather than an array. The server-side Vite is created per project and recreated on config changes, so reusing plugin instances would leave stateful plugins with the state of the previous server.

## Transform cache

Server-side transform results are saved under `rsc-testkit/` in the directory of Vitest's `fsModuleCache` (`fsModuleCachePath`, `node_modules/.vitest-cache` by default) and reused on the next start. Nothing is saved with `fsModuleCache: false`. `vitest --clearCache` and lockfile changes clear it together with Vitest's own cache.

- Saved results are not used when the file contents, the resolved server-side config (`resolve`, `define`, JSX options, plugin names), the adapters, the config file contents or the versions of related packages change
- Before reusing a result, every resolution performed while transforming the file (each import specifier and its target) is done again; if any differs, the file is transformed again. This also catches new files that change a resolution
- Files containing `"use client"`, `"use server"`, `import.meta.glob` or `import.meta.viteRsc`, virtual modules and pre-bundled deps are not saved. Transforming them writes into plugin-rsc's state or depends on other files
- A plugin of yours (`server.plugins`, or `server.plugins` of an adapter) that reads other files while transforming would make a saved result stale when those files change. Set `transformCache: false` when using such plugins
- Broken entries are discarded and transformed again. Entries are written through a rename from a temporary file, so Vitest processes running at the same time never read a partial file

## Externalized packages on the server side

plugin-rsc does not externalize packages that depend on `react` (they are transformed by the server-side Vite). Packages listed in `server.resolve.external` are externalized first and loaded by Node as is. This saves transforming packages with many files on every first `renderServer`.

```ts
rscTestkit({
  server: { resolve: { external: ["@acme/api-client"] } },
});
```

Externalized packages are not resolved with the `react-server` condition, so the React that Node loads for them is a different copy from the one server components use. Only externalize packages that do not use React APIs (`cache`, hooks).
