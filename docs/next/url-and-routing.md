# URL and routing

## URL

Create the request of a page with `routeRequest(route, init)`. `route` is the route of the page file, with route groups and slots (`"/(blog)/posts/[slug]"`). One request aligns the Next router Contexts on the test side, the Next.js request store on the server side and the jsdom URL, and gives the props of the page and the layout for the same URL. Props are not passed automatically: the root is not always a page, and the test plays the role of the server-side parent.

```tsx
import { renderServer } from "@rsc-testkit/react";
import { routeRequest } from "@rsc-testkit/next";
import Page from "./app/(blog)/posts/[slug]/page" with { env: "react-server" };

const { request, pageProps } = routeRequest("/(blog)/posts/[slug]", {
  url: "/posts/hello?page=2",
  cookies: { session: "ada" },
});
const view = await renderServer(<Page {...pageProps} />, { request });

// Another URL of the same route
const other = request.with({ url: "/posts/other" });
await view.rerender(<Page {...other.pageProps} />, { request: other });

// Components that are not pages take the request fields directly
await renderServer(<Header />, { request: { url: "/posts", cookies: { session: "ada" } } });
```

| Option         | Description                                                                                                                                                                                                                                                             |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `url`          | pathname, search and hash (`"/posts/hello?page=2#top"`). It must match `route`, and is required when the route has dynamic segments; otherwise it defaults to the path of the route. Values not starting with a single `/` throw. The hash only goes into the jsdom URL |
| `searchParams` | The search as an object (`{ tag: ["a", "b"] }`) or `URLSearchParams`, instead of a search in `url`. Giving both throws                                                                                                                                                  |
| `hash`         | The hash, instead of one in `url`                                                                                                                                                                                                                                       |
| `cookies`      | The cookies of the request                                                                                                                                                                                                                                              |
| `headers`      | The headers of the request, as any `HeadersInit`                                                                                                                                                                                                                        |
| `layout`       | The route of the layout file the test renders, a leading part of `route` with its route groups (`"/(blog)/posts"`, or `"/"` for `app/layout.tsx`)                                                                                                                       |

| Field         | Description                                                                                                    |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| `pageProps`   | `{ params, searchParams }` of the page. New Promises on every read, since a page may await them more than once |
| `layoutProps` | `{ params }` of the layout, only with `layout`. Pass `children` yourself                                       |
| `request`     | The request itself, so that it can be destructured together with the props                                     |
| `with(init)`  | A new request of the same route with the given options replaced. `params` are matched again from the new `url` |

- `params` are matched from `url` with Next's own route matching: decoded, catch-all segments as arrays, and an empty optional catch-all left out. Route groups and slots are not part of the URL. Intercepting routes are not supported
- `useParams()` returns all the params of the URL. `useSelectedLayoutSegments()` returns `[]` for a page, and with `layout` the segments below the layout, route groups included. `layoutProps.params` only has the params of the layout's segments and those above it
- `pageProps` and `layoutProps` carry the request they were made from. `renderServer` and `rerender` throw when they get the props of one request and another `request` option (or none), so the page and the hooks always read the same URL
- Types: the params of `pageProps` and `layoutProps` are derived from the route strings (`"/posts/[slug]"` gives `{ slug: string }`, `[...x]` gives `string[]`, `[[...x]]` gives `string[]` or nothing), as in the `PageProps<"/route">` and `LayoutProps<"/route">` types Next.js generates. `url` is checked against the route, `layout` must be a leading part of it, and `layoutProps` exists only on requests with a `layout`
- Register the routes Next.js generates (`next dev`, `next build` or `next typegen`) to complete and check them. Routes with route groups are checked after removing the groups:

  ```ts
  import type { AppRoutes } from "../.next/types/routes";

  declare module "@rsc-testkit/next" {
    interface Register {
      routes: AppRoutes;
    }
  }
  ```

- Relative URLs such as `router.push("?page=3")` and relative `redirect()` in Actions are resolved against the jsdom URL (the given `url`) and recorded
- The jsdom URL changes only when `url` is passed and is restored after each test. A basePath is added to the jsdom URL only
- `cookies` takes the values as `cookies().get()` returns them, decoded. They are sent to the server in a `Cookie` header that Next encodes again with `encodeURIComponent`, so `headers().get("cookie")` can differ from the raw header a browser sends (`a={"x":1}` becomes `a=%7B%22x%22%3A1%7D`). A `cookie` header in `headers` is parsed and encoded again the same way, so the raw header cannot be kept
- `rerender(ui, { request })` moves to another URL, keeping the state of Client Components. The cookies of the new request replace the ones Set-Cookie of earlier Actions gave
- Code outside the router that calls `history.pushState` or `history.replaceState` (shallow URL updates) updates `usePathname` and `useSearchParams`, as Next's AppRouter does. Such updates are not navigations and do not render on the server
- When `router.push` or `router.replace` runs in the same task as such an update (nuqs with `shallow: false`), `usePathname` and `useSearchParams` keep the old URL until `rerender` with the new URL, as Next.js keeps them until the server's render arrives
- `router.back()` and `router.forward()` are not recorded in `getNextNavigations()`

The `request` option of `renderServer` takes these fields (`routeRequest` fills them):

| Field     | Default                       | Description                                              |
| --------- | ----------------------------- | -------------------------------------------------------- |
| `url`     | The path of `route`, or `"/"` | pathname, search and hash                                |
| `cookies` | none                          | The cookies of the request                               |
| `headers` | none                          | The headers of the request                               |
| `route`   | none                          | The route of the page file. `params` are matched with it |
| `layout`  | none                          | The route of the layout file the component is in         |

## Search params and nuqs

Search params come from one place, `request.url`:

| Where                      | Reads                                                                 | Updated by                                                                                                                    |
| -------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Server (the page)          | `searchParams` of `pageProps`                                         | `renderServer` or `rerender` with a new request                                                                               |
| Client (`useSearchParams`) | The search of `request.url`                                           | Shallow `history.pushState` / `replaceState` (nuqs with `shallow: true`)                                                      |
| nuqs                       | `useSearchParams` through `NuqsAdapter` from `nuqs/adapters/next/app` | `useQueryState` setters; `shallow: false` goes through `router.push` / `replace`, which is recorded in `getNextNavigations()` |

Wrap with the real Next.js adapter of nuqs and pass the same `request` to both sides:

```tsx
import { NuqsAdapter } from "nuqs/adapters/next/app";

const { request, pageProps } = routeRequest("/search", { url: "/search?q=hello&page=2" });
const view = await renderServer(<Page {...pageProps} />, {
  request,
  wrapper: NuqsAdapter,
});
await userEvent.click(screen.getByRole("button", { name: "Next page" })); // shallow: false
await waitFor(() =>
  expect(getNextNavigations()).toEqual([
    { type: "replace", url: "/search?q=hello&page=3", scroll: false },
  ]),
);
// Navigations are recorded, not performed: render the server output for the new URL yourself
const next = request.with({ url: "/search?q=hello&page=3" });
await view.rerender(<Page {...next.pageProps} />, { request: next });
```

- nuqs batches URL updates, so wait for the URL or the navigation with `waitFor`
- `NuqsTestingAdapter` from `nuqs/adapters/testing` reads its own `searchParams`, not `request.url`, and keeps updates to itself (add `hasMemory` to keep them): `useSearchParams` and the page props still read `request.url`. Give both the same query, and check updates with `onUrlUpdate`

## Testing layout, loading and error files

Each file of a route is a component, tested on its own. The adapter does not assemble them as the router does.

```tsx
// layout.tsx: layoutProps and the children of your choice
const inLayout = routeRequest("/(blog)/posts/[slug]", {
  url: "/posts/hello",
  layout: "/(blog)/posts",
});
await renderServer(<PostsLayout {...inLayout.layoutProps}>The page</PostsLayout>, {
  request: inLayout,
});

// loading.tsx: the fallback while the page streams in
await renderServer(<Page {...pageProps} />, { request, streaming: { fallback: <Loading /> } });

// error.tsx and not-found.tsx: they are Client Components; render them on their own
render(<ErrorPage error={new Error("failed")} reset={() => {}} />);

// What the page throws rejects renderServer
await expect(renderServer(<Page {...pageProps} />, { request })).rejects.toBeNotFound();
```

- The fallback of `streaming: { fallback }` is rendered on the test side as the fallback of the outermost Suspense. Import `Loading` without `{ env: "react-server" }` (it must not be async). Wrapping each segment of the route in Suspense, as Next.js does, is not done
- Whether a page is wrapped in the right layouts, loading and error boundaries is checked in E2E tests
