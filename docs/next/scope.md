# What it checks, and what to check elsewhere

It checks how Server Components, Client Components and Server Actions behave, one part at a time. It does not check what happens once they are assembled into a page, or anything that involves HTTP, the browser or the build.

It can check:

- Rendering Server Components and their branches, including `notFound()`, `redirect()` and `forbidden()`
- Server Action round trips: cookies, `revalidatePath()` / `revalidateTag()` and the page rendered again, and `after()`
- Next.js APIs: `cookies()`, `headers()` and `draftMode()`; the navigation hooks and `useRouter()` (navigations are recorded, not rendered); `next/link`, `next/form`, `next/image`, `next/script` and `next/dynamic`; `unstable_cache()`; `"use cache"` (it runs on every call, and the limits on its arguments and results are checked)
- The URL, `params` and `searchParams`, as props and through the hooks, including nuqs
- `fetch` on the server side, answered by MSW

It does not check:

| Area                       | Examples                                                                                                                                                                                    | Where to check                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Routing and assembly       | Choosing the page and layouts from a URL; assembling layout, template, loading, error and not-found automatically; parallel and intercepting routes; merging the metadata of nested layouts | E2E tests (in a real browser, against the started app)               |
| The HTTP layer             | `proxy.ts`, Route Handlers, `redirects` / `rewrites` / `headers` of next.config, response headers, the Origin check of Server Actions                                                       | E2E tests                                                            |
| How rendering works        | The SSR HTML, HTML streaming, hydration, static or dynamic rendering, prerendering, the checks of Cache Components, `generateStaticParams`                                                  | `next build`, E2E tests                                              |
| How caching actually works | Results reused from the cache, stale data, the difference between `revalidateTag()` and `updateTag()`                                                                                       | E2E tests against the app started with `next build` and `next start` |
| A real browser             | CSS and layout, soft navigation, scrolling, prefetching, bfcache, IntersectionObserver, loading images and fonts, visual comparison                                                         | E2E tests                                                            |
| Build features             | `next/font`, `next/og`, `instrumentation.ts` (`register()` is not called), the Edge runtime                                                                                                 | `next build`, `next dev`                                             |
| Next.js versions           | Versions other than `~16.4`                                                                                                                                                                 | Not supported by `@rsc-testkit/next`                                 |

How this compares with other ways of testing Server Components: [Comparison with other approaches](../comparison.md).
