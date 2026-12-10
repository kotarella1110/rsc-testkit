# API of @rsc-testkit/react

## renderServer

Import Server Components with `with { env: "react-server" }`. Such an import is not loaded on the test side; the module is loaded on the server side when the element is passed to `renderServer`.

```tsx
import { renderServer, screen } from "@rsc-testkit/react";
import userEvent from "@testing-library/user-event";
import { Page } from "./Page" with { env: "react-server" };

test("renders and clicks", async () => {
  const view = await renderServer(<Page id="1" />, {
    request: { cookies: { session: "abc" } },
  });
  await userEvent.click(screen.getByRole("button", { name: "Like" }));
  await view.rerender(<Page id="2" />); // renders again on the server with new props
  await view.rerender(<Page id="2" />, { request: { cookies: { session: "xyz" } } }); // and with another request
  await view.refresh(); // renders again on the server with the same props
});
```

`renderServer(ui, options)` accepts the options of RTL's `render` (`wrapper`, `container`, `baseElement` and so on; `queries` and `hydrate` are not accepted) plus the options below. It returns what RTL's `render` returns, with async `rerender` and `refresh`. `rerender(ui, { request })` renders with another request; without the option it keeps the previous one. Client Components keep their state, as with RTL's `rerender`.

| Option      | Default | Description                                                                                                                                                                    |
| ----------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `request`   | none    | The request context. Read on the server side with `getRequestContext()`. Extend its type, `RequestContext`, with declaration merging                                           |
| `streaming` | `false` | `false` receives the whole Flight response and resolves Suspense boundaries before rendering. `true` renders chunks as they arrive. `{ fallback }` sets the outermost fallback |

- Props of the root element are passed to the server component as is (not serialized through Flight). The test plays the role of the server-side parent
- Values imported with `with { env: "react-server" }` and passed directly as root props are replaced with the real server values. This lets a server component call non-component functions such as `generateMetadata`
- Errors thrown while rendering (such as `notFound()`) reject `renderServer`
- Server Actions are called from the UI. The page is rendered again with the same props within the Action's request and returned in one Flight response together with the Action result (an adapter can change this with `prepareRenderAfterAction`). Errors thrown by an Action reach the caller

## RequestContext and getRequestContext

Extend the type of `request` with declaration merging:

```ts
declare module "@rsc-testkit/react" {
  interface RequestContext {
    locale?: string;
  }
}
```

Read it on the server side with `getRequestContext()` from `@rsc-testkit/react/server`.

## rsc.mock, rsc.unmock and rsc.resetModules

```tsx
import { renderServer, rsc } from "@rsc-testkit/react";

const getUser = vi.fn();
rsc.mock(import("./db"), async (importOriginal) => ({
  ...(await importOriginal()),
  getUser,
}));
rsc.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined }),
}));
```

- `rsc.mock` is not hoisted. Server modules are evaluated on the first `renderServer`, so it can come after `vi.fn()` (no `vi.hoisted` needed)
- The target is `import("./x")` (typed) or a string. Relative paths are relative to the calling file and resolved on the server side (with the `react-server` condition). `import("./x")` is not loaded on the test side
- Calling it after the first `renderServer` of the file throws. Call `rsc.resetModules()` first to change mocks after rendering
- Called in Vitest's `setupFiles` (test side), it applies to every file of the project. A file can override it by mocking the same module
- `rsc.unmock(path)` removes a mock
- `vi.mock` only applies to the test side, not to the server side
