# Supported Next.js APIs

## Setup

[`examples/next`](https://github.com/kotarella1110/rsc-testkit/tree/main/examples/next) is a small App Router app whose tests show each supported API and each limitation.

```ts
// vitest.config.mts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { rscTestkit } from "@rsc-testkit/react/plugin";
import { nextAdapter } from "@rsc-testkit/next/plugin";

export default defineConfig({
  plugins: [react(), rscTestkit({ adapters: [nextAdapter()] })],
  test: {
    environment: "jsdom",
    // Like next dev, <Link> and router.prefetch() do not fetch prefetches
    env: { NODE_ENV: "development" },
  },
});
```

`nextAdapter({ dir })` changes the directory where next.config is looked up. Defaults to the Vite root.

`nextAdapter()` turns on [`server.lazyBarrel`](../react/configuration.md#lazy-barrel) by default: like Next.js, the server side does not load or evaluate the modules that a barrel file free of side effects (`sideEffects` in `package.json`) re-exports but an import does not use. `rscTestkit({ server: { lazyBarrel: false } })` turns it off.

Tests import from `@rsc-testkit/next` (`routeRequest`, `getNextRequests`, `getLastNextAction`, `getNextNavigations` and the error classes). Importing either entry extends the type of `request` (`cookies`, `headers`, `url`, `route`, `layout`) and the matcher types.

On the rsc side `next` is not externalized: Vite transforms it with the `react-server` condition, so the Next.js server code uses the same React as your components.

Next's `<Link>` and `router.prefetch()` fetch prefetches unless `NODE_ENV` is `development`. Vitest sets `NODE_ENV` to `test`, so set `NODE_ENV: "development"` in `test.env`. The adapter does not change it itself because that would affect both modules that capture `NODE_ENV` when they load (such as React) and app code that branches on `test`.

## Supported

The following run Next's own implementation and are covered by this package's tests. Supported means that when a Next.js release in the peer range (16.3 and later 16.x) changes their behavior or entry points, the tests fail and the adapter is fixed.

| API                                                                                                                    | Behavior                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `next/headers` (`cookies`, `headers`, `draftMode`)                                                                     | `request.cookies` and `request.headers` become the request cookies and headers (`request.headers.cookie` is read too)                                                                                                                                                                  |
| `after`, `connection` and `userAgent` from `next/server`                                                               | `after()` callbacks run after the Flight response has been sent                                                                                                                                                                                                                        |
| `notFound`, `redirect`, `permanentRedirect`, `forbidden`, `unauthorized` and `unstable_rethrow` from `next/navigation` | Errors are mapped to `NextHttpError` (`status` 404, 403 or 401) and `NextRedirectError` on the test side. Both work with `instanceof`; they are not constructed by users. Matchers: `toBeNotFound()`, `toBeForbidden()`, `toBeUnauthorized()`, `toRedirectTo(url, { type?, status? })` |
| `next/navigation` hooks (`useRouter`, `usePathname`, `useSearchParams`, `useParams`, `useSelectedLayoutSegment(s)`)    | Return what the `url`, `route` and `layout` of `request` give (see [URL](url-and-routing.md#url))                                                                                                                                                                                      |
| `push` and `replace` of `useRouter()`                                                                                  | Navigations dispatched by Next's router are recorded in `getNextNavigations()`. Nothing navigates                                                                                                                                                                                      |
| `refresh` of `useRouter()`, `retry()` of `catchError`                                                                  | Render again on the server with the same props and `request`                                                                                                                                                                                                                           |
| `prefetch` of `useRouter()`, `<Link>` prefetching                                                                      | Fetch nothing, as in next dev (with `NODE_ENV=development`)                                                                                                                                                                                                                            |
| `revalidatePath`, `revalidateTag`, `updateTag` and `refresh` from `next/cache`                                         | Wrap Next's functions and record the arguments in `getNextRequests()`. Calling them during render throws, as in Next.js                                                                                                                                                                |
| `unstable_cache` and `unstable_noStore` from `next/cache`                                                              | `unstable_cache` uses Next's IncrementalCache (memory only), cleared per test file                                                                                                                                                                                                     |
| `next/link`, `next/form`, `next/image`                                                                                 | Replaced with the App Router entries (`next/dist/client/app-dir/link` and others). `next/link` in a Server Component renders as a Client Component. `images` of next.config is passed to `next/image` on the test side                                                                 |
| next.config                                                                                                            | See [next.config](#nextconfig)                                                                                                                                                                                                                                                         |
| URL                                                                                                                    | See [URL](url-and-routing.md#url)                                                                                                                                                                                                                                                      |
| `next/script`                                                                                                          | Loads the App Router entry. Scripts are inserted after hydration with their `src` and inline content; jsdom does not run them by default                                                                                                                                               |
| `next/dynamic`                                                                                                         | Loads the App Router entry (`next/dist/shared/lib/app-dynamic`). The `loading` component shows until the module loads                                                                                                                                                                  |
| `next/head`                                                                                                            | Loads the App Router entry (`next/dist/client/components/noop-head`), which renders nothing in Server Components and Client Components, as in the App Router                                                                                                                           |
| `useOffline` from `next/offline`                                                                                       | With `experimental.useOffline`, the tree is wrapped with Next's `OfflineProvider`. The adapter does not start Next's connectivity checks, so it stays `false`                                                                                                                          |
| `useLinkStatus` from `next/link`                                                                                       | Reads the Link status of Next's App Router. Nothing navigates, so `pending` stays `false` after a click                                                                                                                                                                                |

## next.config

next.config is read with Next's `loadConfig` in the test phase (`PHASE_TEST`), as next/jest does. When next.config reads environment variables, put them in `test.env` (they are used while loading it). Values from `.env` files do not reach `process.env` in tests, so put the values tests need in `test.env` too.

- Of the `process.env` values the Next.js bundler inlines, the ones that are equal on the test side and the rsc side and do not depend on the dev server (`experimental.authInterrupts`, `basePath`, `trailingSlash` and others) and the values in `env` go into the workers' `process.env`
- `cacheLife`, `experimental.authInterrupts` and `images` are passed where Next.js reads them. `forbidden()` and `unauthorized()` work with `experimental.authInterrupts` in next.config
- next.config with `cacheComponents` is read; it enables `"use cache"`, `cacheTag()` and `cacheLife()`. Its checks during rendering are not reproduced (see ["use cache"](use-cache.md))
