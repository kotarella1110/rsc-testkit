# Writing an adapter

Framework-specific behavior (request stores, error mapping, providers) is added with adapters. Import the types from `@rsc-testkit/react/adapter`.

```ts
import path from "node:path";
import type { RscAdapter } from "@rsc-testkit/react/adapter";

export function myAdapter(): RscAdapter {
  return {
    name: "my",
    server: { setup: path.join(import.meta.dirname, "server.js") },
    client: { setup: path.join(import.meta.dirname, "client.js") },
  };
}
```

| Field               | Description                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`              | The adapter name. Used in error messages and in the transform cache key                                                                      |
| `server.plugins`    | A function returning plugins for the server-side Vite                                                                                        |
| `server.setup`      | Absolute path of a module loaded on the server side. It exports a `ServerSetupModule` (`wrapRequest`, `onError`, `prepareRenderAfterAction`) |
| `server.modules`    | Replaces module specifiers on the server side (`{ "next/cache": "/abs/cache.js" }`). Values are absolute paths                               |
| `server.lazyBarrel` | The default of `server.lazyBarrel` of `rscTestkit`, used unless the user sets it (see [Lazy barrel](configuration.md#lazy-barrel))           |
| `client.plugins`    | A function returning plugins for the test-side Vite                                                                                          |
| `client.setup`      | Absolute path of a module loaded on the test side. It exports a `ClientSetupModule` (`wrapUI`, `mapError`, `checkRootProps`)                 |

`server.setup`, `client.setup` and the values of `server.modules` must be absolute paths (`path.join(import.meta.dirname, ...)`); relative paths throw. A relative path would resolve against the config file, the root or the worker depending on who reads it.

| Hook                                     | Side   | Description                                                                                                                                                     |
| ---------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wrapRequest(request, next, call)`       | server | Wraps renders and Server Action calls                                                                                                                           |
| `onError(error)`                         | server | Returns the digest of an error. Falls back to `error.digest`                                                                                                    |
| `prepareRenderAfterAction(result, call)` | server | Decides whether to render the page after a Server Action. Return `false` to skip it, or a function that wraps the render. Without it, the page renders          |
| `wrapUI(ui, request, { refresh })`       | test   | Wraps the rendered tree. `refresh()` renders that `renderServer` again on the server with the same props                                                        |
| `checkRootProps(props, request)`         | test   | Called with the props of the element given to `renderServer` or `rerender` and the request, before rendering. Throw to reject props that do not fit the request |
| `mapError(error, phase)`                 | test   | Replaces errors thrown by `renderServer` and Server Actions. `phase` (type `RscPhase`) is `"render"` or `"action"`                                              |

- The `request` that `wrapUI` and `wrapRequest` receive is the same object passed to `renderServer`
- `call` (type `RscCall`) is `{ phase, renderKey }`, created for each render and Server Action call. `phase` (type `RscPhase`) is `"render"` or `"action"`. `renderKey` is the same object for one `renderServer` call (including `rerender`, `refresh` and the Server Actions in it). The server side and the test side share a process, so `call` and `renderKey` can key a `WeakMap` to pass what happened in a Server Action to the test side
- `prepareRenderAfterAction` is called inside the `wrapRequest` that wrapped the Server Action, with the same `call`. `result` (type `ActionResult`) is `{ returnValue }` or `{ error }`. The wrapping function has the type `RenderAfterAction`
- `refresh` in the third argument of `wrapUI` (type `RenderControls`) is for operations that render again on the server, like a router refresh
- An error boundary in `wrapUI` that catches an error and renders its children again mounts the tree again with what was last shown (after `refresh`, `rerender` or a Server Action), not with the first render

Load order:

- Test side: the core client setup, then each adapter's `client.setup` in the order of `adapters`, then your Vitest `setupFiles`, then the test file. The core client setup installs the globals the plugin-rsc runtime expects (`__webpack_require__` and others). `client.setup` is added to Vitest's `setupFiles`, so it can call `expect.extend`
- Server side: each adapter's `server.setup` in the order of `adapters`, then `server.setupFiles` of `rscTestkit`. Loaded again whenever server modules are re-evaluated
- `wrapUI` wraps from the inside in the order of `adapters` (later adapters are outside). `wrapRequest` wraps from the outside in that order

Hooks are given as module paths rather than functions so that objects in the config are never touched from the test side.

`@rsc-testkit/react` is experimental as a whole, and minor releases may break its API while 0.x. The adapter API (`@rsc-testkit/react/adapter`, the `adapters` option and the hooks) is outside semver even within that: any release, a patch included, may change it, including the hook arguments and the load order.
