# @rsc-testkit/next

[Japanese](https://github.com/kotarella1110/rsc-testkit/blob/main/packages/next/README.ja.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/kotarella1110/rsc-testkit/main/docs/assets/logo-dark.svg">
    <img alt="rsc-testkit" src="https://raw.githubusercontent.com/kotarella1110/rsc-testkit/main/docs/assets/logo-light.svg" width="360">
  </picture>
</p>

<p align="center"><strong>Integration test Server Components, without a browser.</strong></p>

> [!WARNING]
> Experimental. Supports Next.js 16 from 16.3. It relies on unexported internals of Next.js, so a new minor of Next.js may break it until a release of this package follows. While 0.x, minor releases may break.

A Vitest adapter for [`@rsc-testkit/react`](https://github.com/kotarella1110/rsc-testkit/blob/main/packages/react/README.md) that tests Next.js App Router Server Components, Client Components and Server Actions one at a time. It runs Next's own implementation of `cookies()`, `headers()`, `next/cache`, the navigation hooks and the other APIs, rather than mocks of them.

Assembled pages, HTTP, the browser and the build are left to E2E tests and `next build` (see [What it checks](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/scope.md)).

## Install

```sh
npm install --save-dev @rsc-testkit/react @rsc-testkit/next
```

Peer dependencies: `@rsc-testkit/react`, `next` (`^16.3.0`), `react` (`^19.1.0`) and `vitest` ([tested versions](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/compatibility.md)). Node.js `^24.0.0 || >=26.0.0`. It runs on Vitest only.

## Setup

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

Vitest sets `NODE_ENV` to `test`, and Next's `<Link>` and `router.prefetch()` fetch prefetches unless it is `development`, so set it in `test.env`. `nextAdapter({ dir })` changes where next.config is looked up. Details: [Supported Next.js APIs](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/api-support.md).

## Example

```tsx
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getLastNextAction, routeRequest } from "@rsc-testkit/next";
import PostPage from "./app/posts/[slug]/page" with { env: "react-server" };

test("likes a post, and shows 404 for a missing one", async () => {
  const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });
  await renderServer(<PostPage {...pageProps} />, { request });
  await userEvent.click(screen.getByRole("button", { name: "Like" }));
  expect(await screen.findByRole("button", { name: "Unlike" })).toBeInTheDocument();
  expect(getLastNextAction()?.revalidatedPaths).toEqual([{ path: "/posts/hello" }]);

  const missing = request.with({ url: "/posts/missing" });
  await expect(
    renderServer(<PostPage {...missing.pageProps} />, { request: missing }),
  ).rejects.toBeNotFound();
});
```

[`examples/next`](https://github.com/kotarella1110/rsc-testkit/tree/main/examples/next) is a small App Router app whose tests show each supported API and each limitation.

## Usage

### routeRequest and renderServer

`routeRequest(route, options)` takes the route of the page file and the URL. It matches the params with Next's own route matching and gives the page props for the same request, so the props, the hooks and `cookies()` read one URL.

```tsx
const post = routeRequest("/(blog)/posts/[slug]", {
  url: "/posts/hello?page=2",
  cookies: { session: "ada" },
});
const view = await renderServer(<Page {...post.pageProps} />, { request: post });

const other = post.with({ url: "/posts/other" });
await view.rerender(<Page {...other.pageProps} />, { request: other });
```

Details: [URL and routing](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/url-and-routing.md).

### Server Actions and records

Server Actions run when the rendered tree calls them, and the page renders again in the same request when Next.js would re-render. `getNextRequests()`, `getLastNextAction()` and `getNextNavigations()` record what happened.

```tsx
import { getLastNextAction, getNextNavigations } from "@rsc-testkit/next";

await userEvent.click(screen.getByRole("button", { name: "Save" }));
await screen.findByText("Saved");
expect(getLastNextAction()?.revalidatedPaths).toEqual([{ path: "/account" }]);
expect(getNextNavigations()).toEqual([]);
```

Details: [Server Actions, records and matchers](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/server-actions.md).

### Matchers

```tsx
const missing = routeRequest("/posts/[slug]", { url: "/posts/missing" });
await expect(
  renderServer(<Page {...missing.pageProps} />, { request: missing }),
).rejects.toBeNotFound();
await expect(renderServer(<OldPage />)).rejects.toRedirectTo("/new", { status: 308 });
await expect(renderServer(<AdminPage />)).rejects.toBeForbidden();
```

`toBeUnauthorized()` is there too. Details: [Matchers](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/server-actions.md#matchers).

## Limitations

- No routing: navigations are recorded, and the target page is not rendered
- Layouts, loading and error files are not assembled around pages; test each on its own
- `"use cache"` runs on every call and stores nothing
- Route Handlers, `proxy.ts`, `next/og` and `next/font` do not run

All of them: [Troubleshooting](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/troubleshooting.md#limitations-of-rsc-testkitnext).

## Documentation

| Page                                                                                                                       | Contents                                                          |
| -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [What it checks, and what to check elsewhere](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/scope.md)   | What tests with this adapter show, and where to check the rest    |
| [Supported Next.js APIs](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/api-support.md)                  | The supported APIs, setup and next.config                         |
| [URL and routing](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/url-and-routing.md)                     | `routeRequest`, params, nuqs, layout, loading and error files     |
| [Server Actions, records and matchers](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/server-actions.md) | Server Actions, `getNextRequests`, `getNextNavigations`, matchers |
| ["use cache"](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/next/use-cache.md)                               | What runs, the records and where to check caching                 |
| [generateMetadata](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/metadata.md)                         | `MetadataOf` and `ViewportOf`                                     |
| [How it works](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/how-it-works.md)                                | Processes and what the adapter adds                               |
| [Troubleshooting](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/troubleshooting.md)                   | Timeouts and all the limitations                                  |
| [Compatibility](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/compatibility.md)                              | Tested versions                                                   |

## Contributing

See [CONTRIBUTING.md](https://github.com/kotarella1110/rsc-testkit/blob/main/CONTRIBUTING.md).

## License

MIT
