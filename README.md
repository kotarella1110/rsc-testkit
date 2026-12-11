# React Server Components Test Kit

[Japanese](./README.ja.md)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/logo-dark.svg">
    <img alt="rsc-testkit" src="./docs/assets/logo-light.svg" width="360">
  </picture>
</p>

<p align="center"><strong>Integration test Server Components, without a browser.</strong></p>

rsc-testkit is a toolkit for Vitest that tests React Server Components one component at a time with React Testing Library. Server Components render on the server side, and the result is rendered into jsdom, so Client Components, Server Actions and Suspense work as usual. It works with Vitest only.

```tsx
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { renderServer, rsc, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "../src/app/GuestbookPage.tsx" with { env: "react-server" };

const likeMessage = vi.fn<(id: number) => Promise<number>>(async () => 2);
rsc.mock(import("../src/app/db.ts"), async (importOriginal) => ({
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

This test renders an async Server Component, replaces a server module with `rsc.mock` and shares a `vi.fn` with the server side, and calls a Server Action from the button of a Client Component. It runs as [`examples/react/tests/readme-example.test.tsx`](./examples/react/tests/readme-example.test.tsx).

```mermaid
flowchart LR
  test["Test file<br/>renderServer(element, { request })"]
  server["Server side, react-server condition<br/>renders Server Components to Flight<br/>runs Server Actions"]
  client["Test side, jsdom<br/>decodes Flight, renders it with RTL<br/>Client Components"]
  test -- "element, props, request" --> server
  server -- "Flight" --> client
  client -- "Server Action calls" --> server
```

Details: [How it works](./docs/how-it-works.md).

## Packages

| Package                                                                  | Description                                                              | Documentation                        |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------------ |
| [`@rsc-testkit/react`](https://www.npmjs.com/package/@rsc-testkit/react) | Experimental. The Vitest plugin and `renderServer`                       | [README](./packages/react/README.md) |
| [`@rsc-testkit/next`](https://www.npmjs.com/package/@rsc-testkit/next)   | Experimental. The Next.js App Router adapter (Next.js 16.3 to 16.5 only) | [README](./packages/next/README.md)  |

Both packages are experimental (0.x): minor releases may break the API. They work with Vitest only.

## Documentation

The [docs](./docs) cover how it works, configuration, the API, the Next.js adapter and guides:

- [How it works](./docs/how-it-works.md)
- [What it checks, and what to check elsewhere](./docs/next/scope.md)
- `@rsc-testkit/react`: [Configuration](./docs/react/configuration.md), [API](./docs/react/api.md), [Writing an adapter](./docs/react/adapters.md)
- `@rsc-testkit/next`: [Supported Next.js APIs](./docs/next/api-support.md), [URL and routing](./docs/next/url-and-routing.md), [Server Actions](./docs/next/server-actions.md), ["use cache"](./docs/next/use-cache.md)
- Guides: [Mocking](./docs/guides/mocking.md), [Storybook story args](./docs/guides/storybook-args.md), [generateMetadata](./docs/guides/metadata.md), [Troubleshooting](./docs/guides/troubleshooting.md)
- [Compatibility](./docs/compatibility.md)
- [Comparison with other approaches](./docs/comparison.md)

## Examples

Each test file of the examples shows one thing the toolkit can do, or one thing it cannot.

- [`examples/react`](./examples/react): React Server Components on `@vitejs/plugin-rsc` without a framework
- [`examples/next`](./examples/next): the Next.js App Router with `@rsc-testkit/next`

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE)
