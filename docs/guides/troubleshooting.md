# Troubleshooting

## Server-side state

Server module state is discarded per test file (per test with `server: { isolation: "test" }`). User modules and mock modules are discarded; modules in `node_modules` (React, the plugin-rsc runtime) are kept. Modules in `node_modules` that import a module whose mock was added or removed are re-evaluated too.

`rsc.resetModules()` makes the next `renderServer` re-evaluate the server modules.

## Errors from modules a component does not use

`createContext is not a function` or `... .defineProperty is not a function` thrown from a module that the component does not use, but that a barrel file it imports from re-exports, means the server side evaluated the whole barrel file. Next.js skips those modules when the package declares `"sideEffects": false`. See [Lazy barrel](../react/configuration.md#lazy-barrel): turn on `server.lazyBarrel` (the Next.js adapter does), or replace the module with an empty one on the server side.

## Timeouts

The first `renderServer` of a test file evaluates the server modules (React, the plugin-rsc runtime, the adapters' server setup). The package does that in a `beforeAll` hook as soon as the test file imports `@rsc-testkit/react`, so it counts against `hookTimeout` rather than the first test's `testTimeout`. Under heavy parallel load the first render can still take a few seconds; raise `testTimeout` (for example to `10_000`) rather than disabling file parallelism.

At the end of each test, the renders it started are stopped, together with the refreshes (`router.refresh()`) and Server Actions it did not wait for. They do not render into the document of the tests that follow or add to their records. Wait for what a click starts with `findBy*` or `waitFor` on something that changes.

## Limitations of @rsc-testkit/react

- Renders one component at a time. Routing from a URL, assembling layouts and rendering whole pages are out of scope
- Rendering Server Component stories with Storybook's `composeStories` is out of scope (story `decorators` do not apply)
- With `isolate: true` (Vitest's default) each test file's worker evaluates the server modules again (including React and the plugin-rsc runtime). Transforms are kept by the main server, so later files are faster, but evaluation is paid every time
- The watch mapping exists only after the test file has run once. Right after Vitest starts, changing a file that only the server side reads does not rerun tests that have not run yet
- Transform results are sent as JSON through the socket rather than as temporary file paths like Vitest does
- Which packages stay non-external on the server side is decided by plugin-rsc from the `package.json` in the directory Vitest started in (`process.cwd()`)
- Source maps of modules in `node_modules` are dropped on the server side. Stack traces of errors thrown there point to lines and columns of the transformed code. App files map back to their original lines
- `"use server"` inside `node_modules` is not replaced with `createServerReference` on the test side (Vitest loads it without transforming)
- A file chosen with `userEvent.upload` does not reach a Server Action through a submitted `<form>`: jsdom builds the form's `FormData` from the files it holds itself, and `userEvent.upload` only sets the input's `files` property, so the Action receives an empty file. Pass a `File`, or a `FormData` you build with `append`, to the Action instead

## Limitations of @rsc-testkit/next

- No routing. `router.push`, `<Link>` and `redirect()` in Actions only record navigations; the target is not rendered. Render a layout on its own with `layoutProps`
- Parallel and intercepting routes, file conventions such as `not-found.tsx`, `error.tsx` and `loading.tsx`, and `next/root-params` are not handled
- Route Handlers (`route.ts`), Proxy (`proxy.ts`), `next/og`, `next/font`, the Origin check and `bodySizeLimit` of Server Actions, build-time functions such as `generateStaticParams`, and the `fetch` extensions (the cache Next.js adds to `fetch`) do not run
- With two `renderServer` calls in one test, router operations such as `router.refresh()` go to the one rendered last, and the jsdom URL is the `url` passed last
- `images` of next.config is passed to `next/image` on the test side only. `getImageProps` on the server side uses Next's defaults
- Your app's providers are not added; pass them with `wrapper`
- Rendering Server Component stories with Storybook's `composeStories` is out of scope
