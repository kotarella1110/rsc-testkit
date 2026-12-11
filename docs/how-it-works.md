# How it works

## Processes

```mermaid
flowchart LR
  subgraph main["Vitest main process"]
    vite["Vite server for the rsc environment<br/>with @vitejs/plugin-rsc"]
    relay["relay"]
    cache[("transform cache<br/>(on disk)")]
    relay -- "prepare" --> cache
    relay -- "fetchModule" --> vite
    cache <-- "saved results, transforms on a miss" --> vite
  end
  subgraph worker["Test worker (one process)"]
    subgraph server["server side"]
      runner["ModuleRunner<br/>evaluates server modules,<br/>applies rsc.mock"]
      entry["rsc entry<br/>renders to Flight,<br/>runs Server Actions"]
      runner --> entry
    end
    subgraph test["test side (jsdom)"]
      testfile["test file and RTL"]
      client["Client Components<br/>(normal imports)"]
    end
  end
  runner <-- "Unix socket:<br/>fetchModule, resolveId" --> relay
  testfile -- "renderServer: reference,<br/>props, request" --> entry
  entry -- "Flight" --> testfile
  testfile -- "Server Action arguments<br/>(encodeReply)" --> entry
  testfile --> client
```

The server side and the test side share the worker process. They pass the request, the root props and the records
as plain objects, and the Flight stream and Server Action arguments as React serializes them.

## One renderServer call

```mermaid
sequenceDiagram
  participant T as Test (test side)
  participant S as Server side (ModuleRunner, rsc entry)
  participant M as Main process (relay, Vite)
  T->>S: renderServer(<Page />): the reference, props and request
  S->>M: fetchModule for modules not evaluated yet
  M-->>S: transform results (from the transform cache when possible)
  S->>S: render the element to a Flight stream
  S-->>T: Flight stream
  T->>T: decode to React elements, wait for Client Components, render with RTL in act
  Note over T: a click calls a Server Action
  T->>S: action id and arguments (encodeReply)
  S->>S: decodeReply, run the Action, render the page again when needed
  S-->>T: Flight stream with the result and the page
  T->>T: resolve the Action call and show the new page
```

1. The transform has replaced the component imported with `with { env: "react-server" }` by a reference (its specifier and the importing file)
2. The worker's `ModuleRunner` evaluates the component on the server side, fetching transform results from the main process through the socket
3. The server side renders the element with the given props and the `request` to a Flight stream
4. The test side decodes the stream into React elements, waits for the Client Components it references, and renders them into jsdom with RTL inside `act`
5. A Server Action called from the rendered tree sends its arguments to the server side, which runs it and answers with its result and, when needed, the page rendered again

## Why React Testing Library works as is

The test side receives the same Flight response a browser receives, and decoding it gives an ordinary client React tree: Server Component output as rendered elements, Client Components as the real components loaded with normal imports, Server Actions as functions that call the server, and Suspense as Suspense. RTL's `render` can render that.

Why RTL alone cannot test Server Components:

- Server Component modules must be resolved with the `react-server` condition, while the jsdom test side resolves with client conditions
- The client `react-dom` and RTL's synchronous `render` cannot render async components ([RTL issue #1209](https://github.com/testing-library/react-testing-library/issues/1209))
- Calling a Server Component directly drops the `"use client"` boundaries, so Client Components are treated as server components

What the library takes care of:

- `renderServer` renders inside `await act(...)` and returns after Suspense boundaries resolve (unless `streaming` is set)
- It waits until every Client Component module referenced by the Flight response is loaded before rendering
- `rerender` and `refresh` put a new Flight response into the state of the same React root. The container is the same, so Client Component state is kept by React's usual rules (same component at the same position)
- RTL's `cleanup` runs in the `afterEach` of the core client setup. RTL registers its own `afterEach` only on first import, so with Vitest's `isolate: false` later files would not be cleaned up

## Mechanics

- On the test side (the jsdom worker), a transform replaces imports with `with { env: "react-server" }` by references to the component (the specifier and the importing file). It also replaces `import()` in `rsc.mock(import("./x"))` with a string and appends the calling file
- The server side is transformed by a separate Vite server with `@vitejs/plugin-rsc` (the `rsc` environment). There is one per project in Vitest's main process, created on first use
- Modules are evaluated by a `ModuleRunner` inside the worker. It fetches transform results (`fetchModule`) and resolutions (`resolveId`) from the main server through a Unix socket in `project.tmpDir`. Evaluation happens in the same process as the test, so `vi.fn` works in mocks
- When a test file loads `@rsc-testkit/react`, the main server starts transforming the RSC entry, the adapters' `server.setup` and `server.setupFiles`, and the components imported with `with { env: "react-server" }` with their imports, without waiting for the first `renderServer` (virtual modules and pre-bundled deps are not followed)
- At the start of each unit of re-evaluation, the worker asks the main server which modules were invalidated (watch changes, re-pre-bundling) and drops its local copies. Remaining local results are used without asking the main server
- With `server.lazyBarrel` (on by default with the Next.js adapter), an import through a barrel file that the `sideEffects` field of `package.json` declares free of side effects is rewritten on the server side to import from the module that declares the binding, so the modules the import does not use are not loaded or evaluated, as in Next.js. The files read for it are part of the transform cache entry, and a change to one of them transforms the importer again
- Mocks are applied where the worker's `ModuleRunner` fetches modules. If a resolved module is mocked, a module returning the factory result is returned instead. Server-side transforms do not depend on mocks
- In watch mode, the worker reports the files each test file evaluated on the server side. The main process drops transform results on Vitest watcher changes and reruns the test files that used the file (added to `watchTriggerPatterns`)
- `"use server"` on the Client Component side is replaced with `createServerReference` using plugin-rsc's development reference keys; calling it runs the server-side Action inside the worker
- The server side shares the worker's globals with the test side, where Vitest's jsdom environment replaces `FormData`, `File` and `Blob` with jsdom's while `fetch`, `Request` and `Response` stay Node's. While the server side renders or runs an Action, these three globals return Node's classes, so a `FormData` built in server code can be sent with `fetch`. Server Action arguments are converted to them (keeping the name, type and contents of files). Code that runs outside a render or an Action, such as the top level of a server module, still sees jsdom's

## What the Next.js adapter adds

The sections above apply with or without an adapter. `@rsc-testkit/next` adds the following.

```mermaid
flowchart LR
  subgraph main["Vitest main process"]
    config["next.config<br/>read with Next's loadConfig"]
  end
  subgraph testSide["Test side (jsdom)"]
    rr["routeRequest(route, { url })"]
    router["App Router Contexts<br/>and Next's action queue"]
    history["history.pushState / replaceState"]
    nav[("getNextNavigations()")]
  end
  subgraph serverSide["Server side"]
    page["Page component"]
    stores["Next's workStore and requestStore<br/>in Next's AsyncLocalStorage"]
    apis["cookies(), headers(), redirect(),<br/>next/cache: Next's own code"]
  end
  config -- "process.env values, images" --> router
  config -- "process.env values, cacheLife,<br/>authInterrupts" --> stores
  rr -- "pageProps" --> page
  rr -- "request: url, route, layout" --> router
  rr -- "request: url, cookies, headers" --> stores
  stores --> apis
  page --> apis
  router -- "router.push, Link clicks,<br/>redirect() in Actions:<br/>recorded, not performed" --> nav
  router -- "router.refresh():<br/>renders again" --> stores
  history -- "updates usePathname,<br/>useSearchParams" --> router
```

```mermaid
sequenceDiagram
  participant T as Test side
  participant A as Adapter (server side)
  participant N as Next's code
  T->>A: Server Action call
  A->>A: create a workStore and a requestStore for the Action
  A->>N: run the Action (cookies().set, revalidatePath, redirect, ...)
  N-->>A: Set-Cookie, revalidations, or a thrown redirect or notFound
  A->>A: decide as Next's action handler does
  alt revalidated, cookies changed, or notFound and similar errors
    A->>N: render the page in the same request, in the render phase
  else no change, or redirect()
    A->>A: do not render the page
  end
  A-->>T: Flight with the result and the page, if rendered
  T->>T: record the request in getNextRequests(), a redirect in getNextNavigations()
```

- **Request stores.** Each render and Server Action call runs inside Next's own work store and request store, put into Next's AsyncLocalStorage, so `cookies()`, `headers()`, `draftMode()`, `after()` and the `next/cache` functions run with Next's implementation
- **App Router on the test side.** The rendered tree is wrapped with the same Contexts as Next's App Router (pathname, search params, params, layout segments, the router instance) and Next's real action queue. Navigations from `useRouter()`, `<Link>` and `redirect()` are recorded instead of performed; shallow `history.pushState` / `replaceState` updates reach `usePathname()` and `useSearchParams()`
- **next.config.** It is read with Next's `loadConfig`, and the `process.env` values the Next.js bundler would inline are set to the same values on both sides
- **Entry points.** `next/link`, `next/form`, `next/navigation` and the other components resolve to the entry points the App Router uses. On the rsc side these are Next's ESM copies; the Client Component references they create load the CommonJS modules on the test side, so both sides share one set of Contexts
- **After a Server Action.** The adapter makes the decision of Next's action handler (revalidations, cookie changes, errors) and renders the page again in the same request, as Next.js answers an Action with the new page
- **"use cache".** Each call runs in a cache scope that Next's own functions recognize, without storing anything, and its arguments and result go through React Flight and back, as Next.js serializes them
- **Next.js internals.** Everything that relies on unexported internals of Next.js is collected in one place and watched by tests that fail when a Next.js release changes it
