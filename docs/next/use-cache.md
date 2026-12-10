# "use cache"

`"use cache"` functions run on every call and nothing is stored, the way Next.js runs them in Draft Mode. Passing tests do not show that results are cached, or that `revalidateTag()` and `updateTag()` refresh them (see [Where to check each concern](#where-to-check-each-concern)).

Each call runs in a Next.js cache scope, so Next's own functions behave as inside `"use cache"`:

- `cookies()` and `headers()` throw Next's error; `draftMode().isEnabled` can be read, and `enable()` / `disable()` throw
- `cacheTag()` and `cacheLife()` work (they need `cacheComponents` in next.config, as in Next.js) and are recorded in `cacheCalls` of `getNextRequests()`
- `"use cache: private"` may read `cookies()` and `headers()`
- Both function-level and file-level directives are supported
- The limits on arguments and return values are checked with the same React Flight serialization as in Next.js. Each call receives copies of its arguments, values it only passes through (`children`, Server Actions) arrive as references that throw when read, and Server Components in the result render inside the call

Each call is recorded in `cacheCalls` of `getNextRequests()` with these fields:

| Field       | Value                                                                                                                                                                                                                                                 |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`      | The name of the function (the export name for a file-level directive), or `undefined` for an anonymous function                                                                                                                                       |
| `location`  | `"<file relative to the Vite root>:<line>:<column>"` of the function in the source, which tells apart functions without a name                                                                                                                        |
| `kind`      | `"default"`, or the word after `"use cache:"` such as `"private"`                                                                                                                                                                                     |
| `parent`    | The record of the `"use cache"` call this one ran in, or `undefined`                                                                                                                                                                                  |
| `tags`      | The tags of the entry Next.js would store: those passed to `cacheTag()` in this call and the tags of the `"use cache"` calls nested in it                                                                                                             |
| `cacheLife` | `{ stale, revalidate, expire, explicit }` of that entry. `explicit` is `true` when `cacheLife()` was called. When it is `false`, the values are the `default` profile of next.config, lowered by nested calls with shorter lifetimes, as Next.js does |

## Where to check each concern

| Concern                                                                           | Where to check                                                                                                     |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `cookies()` or `headers()` read inside a cache scope                              | This library: Next's error is thrown                                                                               |
| Tags that are missing, or that do not match the ones an action revalidates        | This library: compare `tags` of `cacheCalls` with `revalidatedTags` of the action. Confirm the result in E2E tests |
| Stale data, and the difference between `revalidateTag()` and `updateTag()`        | E2E tests against the app started with `next build` and `next start`                                               |
| Arguments and return values that cannot be serialized                             | This library (the same React Flight serialization as in Next.js), and `next dev` / `next build`                    |
| The checks of Cache Components (uncached data outside Suspense, staged rendering) | `next build`                                                                                                       |

## Testing "use cache"

- Render the page or the component that calls the function. A `"use cache"` function called directly from a test, outside a render or a Server Action, throws, because there is no request for it to run in
- Find the call in `cacheCalls` by `name` (or `location` for an anonymous function), and check its `tags` and `cacheLife`
- After an action, check that the tags it revalidates are among the tags of the calls that show the changed data

```tsx
await renderServer(<LatestPostsPage />);
const latestPosts = getNextRequests()[0].cacheCalls.find((call) => call.name === "latestPosts");
expect(latestPosts).toMatchObject({
  tags: ["posts"],
  cacheLife: { revalidate: 3600, explicit: true },
});

await userEvent.click(screen.getByRole("button", { name: "Reload posts" }));
await expect.poll(() => getLastNextAction()?.revalidatedTags).toEqual(["posts"]);
expect(latestPosts?.tags).toEqual(expect.arrayContaining(getLastNextAction()!.revalidatedTags));
```
