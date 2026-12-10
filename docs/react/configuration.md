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

| Option              | Default                                                       | Description                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `adapters`          | `[]`                                                          | Adds framework-specific behavior (see [Writing an adapter](adapters.md))                                                                                     |
| `server.setupFiles` | `[]`                                                          | Files loaded on the server side before rendering. Loaded again whenever server modules are re-evaluated                                                      |
| `server.isolation`  | `"file"`                                                      | Unit of re-evaluating server modules. `"test"` re-evaluates them for every test                                                                              |
| `server.plugins`    | none                                                          | A function that returns plugins added to the server-side Vite. The `plugins` of your config are not passed to the server side, so add the ones it needs here |
| `server.resolve`    | none                                                          | Added to the server-side `resolve`. Accepts `alias`, `conditions`, `dedupe` and `external`                                                                   |
| `server.define`     | none                                                          | Added to the server-side `define`                                                                                                                            |
| `server.lazyBarrel` | `false`, or the adapter's default (`true` with `nextAdapter`) | Does not load the modules a barrel file free of side effects re-exports but an import does not use (see [Lazy barrel](#lazy-barrel)). `false` turns it off   |
| `transformCache`    | Vitest's `fsModuleCache`                                      | Saves server-side transform results to disk and reuses them on the next start (see [Transform cache](#transform-cache)). `false` turns it off                |

Only `root`, `mode`, `resolve.alias`, `envDir`, `envPrefix`, the JSX options (`oxc.jsx`) and `define` are passed on to the server side.

## define and test.env

`define` of the Vitest (Vite) config applies to both the test side and the server side. Use `server.define` to give the server side a different value, for example `process.env.NEXT_RUNTIME` set to `"nodejs"` on the server side only, or a `__SERVER__` flag of your own. Environment variables read at run time need no define: the server side runs in the same process, so `test.env` applies to it as is.

`server.plugins` takes a function rather than an array. The server-side Vite is created per project and recreated on config changes, so reusing plugin instances would leave stateful plugins with the state of the previous server.

## Transform cache

Server-side transform results are saved under `rsc-testkit/` in the directory of Vitest's `fsModuleCache` (`fsModuleCachePath`, `node_modules/.vitest-cache` by default) and reused on the next start. Nothing is saved with `fsModuleCache: false`. `vitest --clearCache` and lockfile changes clear it together with Vitest's own cache.

- Saved results are not used when the file contents, the resolved server-side config (`resolve`, `define`, JSX options, plugin names), the adapters, the config file contents or the versions of related packages change
- Before reusing a result, every resolution performed while transforming the file (each import specifier and its target) is done again; if any differs, the file is transformed again. This also catches new files that change a resolution
- Files read to rewrite an import past a barrel file (see [Lazy barrel](#lazy-barrel)), and the `package.json` that declares it free of side effects, must have the same contents. A barrel file in a linked workspace package, which the lockfile does not cover, is checked this way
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

## Lazy barrel

`server.lazyBarrel` is the same idea as the "lazy barrel" of Rspack and Rolldown. When a barrel file (a module that only re-exports other modules) is declared free of side effects by the `sideEffects` field of its `package.json` (`"sideEffects": false`, or a list of files that does not include the barrel), the modules it re-exports that an import does not use are not loaded or evaluated on the server side. Next.js (Turbopack and webpack, in `next dev` and `next build`) does the same.

Without it, Vite in development evaluates every module a barrel file re-exports. On the server side that can fail where Next.js does not: a hook module without `"use client"` that calls `createContext()` at the top level throws `createContext is not a function` under the `react-server` condition, and a module that imports a `"use client"` chunk can see client references in place of its values.

It works by rewriting a static import on the server side to import each binding from the module that declares it:

```ts
// in a Server Component
import { HelpLink } from "@acme/ui/shared";
// becomes, when @acme/ui declares "sideEffects": false
import { HelpLink } from "/node_modules/@acme/ui/dist/shared/HelpLink.mjs";
```

- Re-exports are followed through `export { x } from`, `export * from`, an `import` exported again with `export { x }`, and barrel files that re-export other barrel files. TypeScript barrel files and type-only exports are read too
- Each barrel file passed through must be declared free of side effects in its nearest `package.json` (patterns without `/` match the file name in any directory, as in Vite and Rollup)
- It applies to every module transformed on the server side, including packages in `node_modules` that are not externalized. Externalized packages are left to Node

It is not full tree-shaking. The import is left as it is, and the whole barrel file and everything it re-exports are loaded, when:

- It is a namespace import (`import * as ui from`), a side-effect-only import (`import "x"`) or a dynamic `import()`
- A barrel file on the way has no `sideEffects` field, or its file matches the `sideEffects` patterns
- A barrel file on the way has `"use client"` or `"use server"` (it is a reference boundary that plugin-rsc rewrites)
- The binding comes from a namespace (`export * as ns from`, or `import * as ns` exported again), or two `export *` provide the same name
- A module on the way is CommonJS or cannot be parsed

Unused code inside the module that declares the binding is evaluated as usual.

It is off unless an adapter turns it on (`nextAdapter()` does). `server.lazyBarrel: false` turns it off, and takes precedence over the adapter. If an import is left as it is and a module of the barrel file still fails on the server side, replace that module with an empty one there:

```ts
rscTestkit({
  server: {
    plugins: () => [
      {
        name: "stub-hooks-on-server",
        enforce: "pre",
        resolveId(source) {
          if (this.environment.name === "rsc" && source === "@acme/api-client/hooks")
            return "\0hooks-stub";
        },
        load(id) {
          if (id === "\0hooks-stub") return "export {};";
        },
      },
    ],
  },
});
```
