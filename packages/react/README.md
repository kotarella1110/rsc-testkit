# @rsc-testkit/react

[Japanese](https://github.com/kotarella1110/rsc-testkit/blob/main/packages/react/README.ja.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/kotarella1110/rsc-testkit/main/docs/assets/logo-dark.svg">
    <img alt="rsc-testkit" src="https://raw.githubusercontent.com/kotarella1110/rsc-testkit/main/docs/assets/logo-light.svg" width="360">
  </picture>
</p>

<p align="center"><strong>Integration test Server Components, without a browser.</strong></p>

> [!WARNING]
> Experimental. It relies on unexported internals of Vite, Vitest and `@vitejs/plugin-rsc`. While 0.x, minor releases may break the API.

A Vitest toolkit for testing React Server Components one component at a time with React Testing Library (RTL). Server Components render on the server side, and the result is rendered into jsdom, so Client Components, Server Actions and Suspense work with RTL as usual.

RTL alone cannot test them: Server Component modules must be resolved with the `react-server` condition, the client `react-dom` cannot render async components, and calling a Server Component directly drops the `"use client"` boundaries.

The Next.js App Router adapter is [`@rsc-testkit/next`](https://github.com/kotarella1110/rsc-testkit/blob/main/packages/next/README.md).

## Install

```sh
npm install --save-dev @rsc-testkit/react
```

Peer dependencies: `vite`, `vitest`, `react` and `react-dom` (`^19.1.0`) and `@testing-library/react` ([tested versions](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/compatibility.md)). `@vitejs/plugin-rsc` comes as a dependency, at the version the tests ran against. If your app installs its own plugin-rsc, the toolkit keeps using its copy. Node.js `^24.0.0 || >=26.0.0`. It is a Vitest plugin and does not work with other test runners such as Jest.

## Setup

```ts
// vitest.config.mts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { rscTestkit } from "@rsc-testkit/react/plugin";

export default defineConfig({
  plugins: [react(), rscTestkit()],
  test: { environment: "jsdom" },
});
```

TypeScript 5.3 or later with `module` set to `esnext`, `preserve` or `nodenext` type-checks `with { env: "react-server" }`. Options and Vite+ projects: [Configuration](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/configuration.md).

## Example

```tsx
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { renderServer, rsc, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "./GuestbookPage" with { env: "react-server" };

const likeMessage = vi.fn<(id: number) => Promise<number>>(async () => 2);
rsc.mock(import("./db"), async (importOriginal) => ({
  ...(await importOriginal()),
  listMessages: async () => [{ id: 7, text: "Hello", likes: 1 }],
  likeMessage,
}));

test("likes a message through a Server Action", async () => {
  await renderServer(<GuestbookPage title="Guestbook" />);
  await userEvent.click(screen.getByRole("button", { name: "Like (1)" }));
  expect(await screen.findByRole("button", { name: "Like (2)" })).toBeInTheDocument();
  expect(likeMessage).toHaveBeenCalledWith(7);
});
```

The [examples](https://github.com/kotarella1110/rsc-testkit/tree/main/examples) show each capability and limitation as a test file, without a framework and on the Next.js App Router.

## Usage

### Rendering

Import Server Components with `with { env: "react-server" }`; they are loaded on the server side when the element is passed to `renderServer`. Root props reach the component as they are.

```tsx
const view = await renderServer(<Page id="1" />, { request: { locale: "en" } });
await userEvent.click(screen.getByRole("button", { name: "Like" }));
await view.rerender(<Page id="2" />); // renders again on the server with new props
await view.refresh(); // renders again with the same props
```

Read the `request` on the server side with `getRequestContext()` from `@rsc-testkit/react/server`, and type it with declaration merging:

```ts
declare module "@rsc-testkit/react" {
  interface RequestContext {
    locale?: string;
  }
}
```

Details: [API](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/api.md).

### Mocking server modules

```tsx
import { rsc } from "@rsc-testkit/react";

const getUser = vi.fn();
rsc.mock(import("./db"), async (importOriginal) => ({ ...(await importOriginal()), getUser }));
```

`vi.mock` only reaches the test side. Details: [Mocking](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/mocking.md).

### Mocking HTTP APIs with MSW

Server-side `fetch` runs in the same process as the test, so an MSW server started in Vitest's `setupFiles` answers it.

```ts
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
```

Details: [Mocking](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/mocking.md#http-apis-with-msw).

## Limitations

- Renders one component at a time. Routing from a URL, assembling layouts and whole pages are left to E2E tests
- Each test file evaluates the server modules again with Vitest's default `isolate: true`

All of them: [Troubleshooting](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/troubleshooting.md#limitations-of-rsc-testkitreact).

## Documentation

| Page                                                                                                         | Contents                                                                               |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| [How it works](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/how-it-works.md)                  | Processes, one `renderServer` call, why RTL works                                      |
| [Configuration](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/configuration.md)          | Options, `server.*`, `define`, the transform cache, externalized packages, lazy barrel |
| [API](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/api.md)                              | `renderServer`, `rerender`, `refresh`, `rsc.mock`, `RequestContext`                    |
| [Writing an adapter](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/react/adapters.md)          | The adapter API (experimental)                                                         |
| [Mocking](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/mocking.md)                     | `rsc.mock`, MSW and `vi.mock`                                                          |
| [Storybook story args](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/storybook-args.md) | Reusing the args of stories                                                            |
| [Troubleshooting](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/guides/troubleshooting.md)     | Server-side state, timeouts, limitations                                               |
| [Compatibility](https://github.com/kotarella1110/rsc-testkit/blob/main/docs/compatibility.md)                | Tested versions                                                                        |

## Contributing

See [CONTRIBUTING.md](https://github.com/kotarella1110/rsc-testkit/blob/main/CONTRIBUTING.md).

## License

MIT
