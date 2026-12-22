# Server Actions, records and matchers

## Server Actions

- `cookies().set` and `delete` only work inside Server Actions. Calling them during render throws, as in Next.js
- After an Action, as in Next's action handler, the request moves to the render phase, cookies are aligned and revalidations are passed to IncrementalCache before the page renders outside the Action within the same request. Deleted cookies show an empty value in that render
- The page renders after an Action when Next.js decides to re-render (`revalidatePath`, `revalidateTag`, `updateTag`, `refresh`, cookie changes), when the Action ends with `notFound()` and similar, or when it throws after revalidating. It does not render after `redirect()`
- Set-Cookie from an Action applies to the cookies of the following renders and Actions of the same `renderServer` (expired cookies are removed, as in a browser). It does not carry over to another `renderServer`
- `redirect()` in an Action rejects the Action call with a `NextRedirectError` marked `handled`, as Next's router does, and records the navigation in `getNextNavigations()`. When React passes that rejection to an error boundary (`<form action>`, `formAction`, `useActionState`, or an Action awaited without catching in `startTransition` of `useTransition`), the rendered tree stays on screen and is mounted again, so client state under it (`useState`, uncontrolled inputs) resets, as Next's `RedirectBoundary` does for its segment
- The update showing the Action result and the update with the re-rendered page are not guaranteed to land in the same render. Wait for the re-rendered page with `findBy*` or `waitFor`

```tsx
await expect(renderServer(<Page id="missing" />)).rejects.toBeNotFound();
await expect(renderServer(<Page id="old" />)).rejects.toRedirectTo("/new", { status: 307 });
await expect(renderServer(<AdminPage />)).rejects.toBeForbidden();
await expect(renderServer(<MyPage />)).rejects.toBeUnauthorized();
```

`toRedirectTo` compares the URL with Vitest's equality, so asymmetric matchers such as `expect.stringMatching(/^\/posts\//)` work. `type` is `"push"` or `"replace"`, and `status` is the one Next.js puts in the redirect error: `307` for `redirect()` (also in Actions) and `308` for `permanentRedirect()`.

## Records

`getNextRequests()` returns the renders and Server Actions of the current test in order. The render after an Action is part of that Action. It is empty again in every test. `getLastNextAction()` returns the last Server Action among them (or `undefined`).

| Field              | Description                                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `phase`            | `"render"` or `"action"`                                                                                         |
| `setCookies`       | Set-Cookie of the response (Next's `ResponseCookie` shape). `delete` gives an expired cookie with an empty value |
| `revalidatedPaths` | `{ path, type? }` passed to `revalidatePath`                                                                     |
| `revalidatedTags`  | Tags passed to `revalidateTag` and `updateTag`                                                                   |
| `refreshed`        | Whether `refresh()` was called                                                                                   |
| `rerendered`       | Whether Next.js re-renders after the Action                                                                      |
| `cacheCalls`       | Each `"use cache"` call, in the order the calls finished. See ["use cache"](use-cache.md)                        |
| `after`            | A Promise that resolves when every `after()` callback has finished and rejects when one throws                   |

`getNextNavigations()` returns the navigations started in the current test by `router.push`, `router.replace`, `<Link>` clicks and `redirect()` in Actions, in order, as `{ type: "push" | "replace", url, scroll }`. `url` is the pathname, search and hash for the same origin. It is empty again in every test.

```tsx
import { getLastNextAction, getNextNavigations } from "@rsc-testkit/next";

await renderServer(<Page />, { request: { cookies: { session: "old" } } });
await userEvent.click(screen.getByRole("button", { name: "Save" }));
const action = getLastNextAction();
expect(action?.setCookies).toContainEqual(
  expect.objectContaining({ name: "session", value: "new" }),
);
expect(action?.revalidatedPaths).toEqual([{ path: "/account/edit" }]);
await action?.after; // waits for after() callbacks, including their fetches

await userEvent.click(screen.getByRole("link", { name: "All posts" }));
expect(getNextNavigations()).toEqual([{ type: "push", url: "/posts", scroll: true }]);
```

Wait for `after()` called during a render through `after` of the render record in `getNextRequests()`.

For mocking HTTP APIs with MSW, see "Mocking HTTP APIs with MSW" in the [`@rsc-testkit/react` README](../guides/mocking.md#http-apis-with-msw). The cache options Next.js adds to `fetch` (`cache: "force-cache"`, `next: { revalidate }`) do not run, and responses are not cached.

## Matchers

`toBeNotFound()`, `toBeForbidden()`, `toBeUnauthorized()` and `toRedirectTo(url, { type?, status? })` are registered automatically by the client setup that `nextAdapter()` adds to `setupFiles`. Their types apply once TypeScript reads `@rsc-testkit/next` or `@rsc-testkit/next/plugin`. When neither is part of the type-checked files (for example, a test that only imports `@rsc-testkit/react`), add one line to a `.d.ts` file in your tests:

```ts
/// <reference types="@rsc-testkit/next" />
```
