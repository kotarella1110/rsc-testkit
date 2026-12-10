# Comparison with other approaches

rsc-testkit is one of several ways to test React Server Components. This page shows what each approach runs, what it can check, and where rsc-testkit fits, so you can pick the right tool for each layer of your tests. The facts about other tools come from their own documentation as of December 2026; check their docs for updates.

## Summary

| Approach                                                  | Where it runs                                  | Server Components as real RSC      | Server Action round trip | Next.js APIs                                           | Routing and layouts              |
| --------------------------------------------------------- | ---------------------------------------------- | ---------------------------------- | ------------------------ | ------------------------------------------------------ | -------------------------------- |
| rsc-testkit                                               | Node (server side) and jsdom (test side)       | Yes                                | Yes                      | Next's own implementation, per call                    | No (one component at a time)     |
| storybookjs/vitest-plugin-rsc                             | Next's runtime in a browser tab (Browser Mode) | Yes                                | Yes                      | Next's own runtime                                     | Yes (renders a route from a URL) |
| Storybook `experimentalRSC` (`@storybook/nextjs-vite`)    | Browser                                        | No (async components in Suspense)  | Not supported yet        | Mocked `next/headers`, `next/navigation`, `next/cache` | No                               |
| next-router-mock                                          | Your test environment (Jest, Storybook)        | Not applicable (Client Components) | Not applicable           | Mocked `next/router`, `next/navigation`                | In-memory URL only               |
| React Testing Library alone (calling the async component) | jsdom                                          | No                                 | No                       | Must be mocked                                         | No                               |
| E2E tests (in a real browser, against the started app)    | Real browser and the real Next.js server       | Yes                                | Yes                      | Real                                                   | Yes                              |

## storybookjs/vitest-plugin-rsc

[vitest-plugin-rsc](https://github.com/storybookjs/vitest-plugin-rsc) runs Next.js's real runtime inside the browser tab of Vitest Browser Mode. `renderServer({ url })` renders a route and hydrates it, and `renderServer(<Component />)` renders a single Server Component. Its README lists routes, layouts, `loading.tsx`, error boundaries, redirects, Route Handlers, caching and `proxy.ts` as behaving as in Next.js, and Next's compiler handles `next/font`, `next/image` and `next/dynamic`. Server code runs in the tab, with an in-memory file system and databases compiled to WebAssembly.

Choose it when you want page-level tests that go through Next's routing and file conventions without starting a server. It is closer to a running app than rsc-testkit.

Things to know (from its README): it is alpha and its API can change; it runs Next's own e2e tests and reports 85% of the applicable ones passing on `next@16.4.5`; it needs Vite 8, Vitest 5.0.4 or later in Browser Mode, Next.js 16.4 or later, and `@next/routing` at the same version as `next`; native addons and TCP sockets are not available, and `test.concurrent` within a file is not supported.

How rsc-testkit differs: rsc-testkit does not route or assemble layouts, and it does not run in a browser. Server code runs in Node, so Node APIs, native addons and network clients work as in your app, and tests run in jsdom like other React Testing Library tests. Each Next.js API runs with Next's implementation, but only for the parts listed in [Supported Next.js APIs](./next/api-support.md).

## Storybook `experimentalRSC`

With `features.experimentalRSC` in `@storybook/nextjs-vite`, Storybook renders Server Components in the browser by wrapping each story in Suspense. `next/headers`, `next/navigation` and `next/cache` are replaced with mocks whose calls you can assert on.

Choose it for visual development and visual tests of Server Component UI, with data from MSW or mocked modules.

Things to know (from the Storybook docs): Server Actions are not supported yet; components that use the file system or Node-only libraries need their data layer mocked, because the code runs in the browser; and the `next/*` modules are mocks rather than Next's implementation.

rsc-testkit can reuse the `args` of such stories as props (see [Storybook story args](./guides/storybook-args.md)), but it does not render stories or apply decorators.

## next-router-mock

[next-router-mock](https://github.com/scottrippey/next-router-mock) replaces `next/router`, and `next/navigation` through `next-router-mock/navigation`, with an in-memory router. It supports `useRouter`, `usePathname`, `useParams` and `useSearchParams` (its README lists `useSelectedLayoutSegment(s)` as not supported yet).

Choose it for Client Components that read or change the URL, in a test setup without Server Components.

With `@rsc-testkit/next`, the navigation hooks and `useRouter()` read the URL given in `request` through Next's own App Router Contexts, and navigations are recorded rather than performed (see [URL and routing](./next/url-and-routing.md)). You do not need both in the same test.

## React Testing Library alone

[React Testing Library issue #1209](https://github.com/testing-library/react-testing-library/issues/1209) (open) tracks support for Server Components. Workarounds discussed there:

- Call the async component and render the result: `render(await Page(props))`. It works for one level, but async children inside it are not resolved, and `"use client"` boundaries are lost because the component is not rendered as RSC
- Wrap it in Suspense: `render(<Suspense><Page /></Suspense>)`. Reports in the issue say it depends on the React version
- Render to HTML on the server with React DOM's server APIs and query the HTML. Nested async components resolve, but nothing is interactive

The Next.js docs say that Vitest does not support async Server Components and recommend E2E tests for them ([Vitest guide](https://nextjs.org/docs/app/guides/testing/vitest)).

These need no extra tooling and are fast. Splitting data fetching from presentation, and testing the presentation component with plain React Testing Library, remains a good choice when the component has no server-only behavior worth testing.

## E2E tests

E2E tests (in a real browser, against the started app) check what rsc-testkit cannot: routing, the HTTP layer, SSR and hydration, how caching actually works, and real browser behavior. [What it checks, and what to check elsewhere](./next/scope.md) lists these areas.

They start the whole app and a browser, so each test takes longer, and the data has to come from the running app's backend or its mocks.

## Using them together

- rsc-testkit for Server Components, Client Components and Server Actions one part at a time: branches, data from MSW, cookies, revalidation and the page rendered after an Action
- E2E tests for a few flows through whole pages, the HTTP layer and caching
- vitest-plugin-rsc, if you want page-level tests through Next's routing without a server
- Storybook for visual development and visual tests
