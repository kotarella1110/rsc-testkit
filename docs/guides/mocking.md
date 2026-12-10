# Mocking

| What to replace                                             | Use        |
| ----------------------------------------------------------- | ---------- |
| HTTP APIs                                                   | MSW        |
| Non-HTTP server dependencies (databases, SDKs, environment) | `rsc.mock` |
| Modules only loaded on the test side (by Client Components) | `vi.mock`  |

## Server modules with rsc.mock

`rsc.mock` replaces modules on the server side, where Server Components and Server Actions run. `vi.mock` does not reach them. See [rsc.mock, rsc.unmock and rsc.resetModules](../react/api.md#rscmock-rscunmock-and-rscresetmodules) for the details.

```tsx
import { renderServer, rsc } from "@rsc-testkit/react";

const getUser = vi.fn();
rsc.mock(import("./db"), async (importOriginal) => ({
  ...(await importOriginal()),
  getUser,
}));
```

## HTTP APIs with MSW

`fetch` in Server Components and Server Actions runs in the same worker process as the test. Start `setupServer` from `msw/node` in Vitest's `setupFiles` (test side) and it also intercepts server-side `fetch`. Do not put it in `server.setupFiles` of `rscTestkit`: server modules are loaded again on every re-evaluation, which would start another MSW server each time.

```ts
// vitest.setup.ts (Vitest setupFiles)
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./mocks/node"; // setupServer(...handlers)

beforeAll(() => server.listen({ onUnhandledFrame: "error" })); // onUnhandledRequest in MSW 2
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

`server.use` inside a test also applies to server-side fetches. This example overrides GET and PATCH and checks that the page rendered after the Action shows the new value:

```tsx
test("shows the new name after renaming", async () => {
  let name = "Ada Lovelace";
  server.use(
    http.get(PROFILE, () => HttpResponse.json({ name })),
    http.patch(PROFILE, async ({ request }) => {
      name = ((await request.json()) as { name: string }).name;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  await renderServer(<EditPage />);
  const input = await screen.findByRole("textbox", { name: "Name" });
  await userEvent.clear(input);
  await userEvent.type(input, "Grace Hopper");
  await userEvent.click(screen.getByRole("button", { name: "Rename" }));
  expect(await screen.findByText("Grace Hopper")).toBeInTheDocument();
});
```

- `server.use` and `onUnhandledFrame: "error"` apply to `fetch` on both the test side and the server side. MSW 3 ignores the `onUnhandledRequest` option of MSW 2, so unhandled requests would reach the network
- Headers added on the server side (such as forwarded cookies) can be checked with `server.events.on("request:start", ({ request }) => ...)`. Remove the listeners with `server.events.removeAllListeners()` after the test
- A `fetch` that runs after the test has finished (one the render does not wait for, or one in work that runs later) can arrive after MSW is closed and become an unhandled error
- With the Next.js adapter, wait for `fetch` inside `after()` through the records, and note that the cache options Next.js adds to `fetch` do not run (see [Records](../next/server-actions.md#records))

## Test-side modules with vi.mock

`vi.mock` replaces what the test side loads: Client Components and the modules they import, such as a browser SDK. The Server Components still run for real on the server side.

```tsx
vi.mock("./analytics", () => ({ track: vi.fn<(event: string) => void>() }));

test("tracks a share", async () => {
  await renderServer(<ArticlePage slug="hello" />);
  await userEvent.click(screen.getByRole("button", { name: "Share" }));
  expect(track).toHaveBeenCalledWith("share:hello");
});
```
