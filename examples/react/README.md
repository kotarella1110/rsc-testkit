# Example: React Server Components without a framework

A small guestbook built with [`@vitejs/plugin-rsc`](https://github.com/vitejs/vite-plugin-react/tree/main/packages/plugin-rsc) and tested with [`@rsc-testkit/react`](../../packages/react). Each test file shows one thing the toolkit can do, or one thing it cannot.

```sh
pnpm install
pnpm build          # the example uses the built packages, as an installed package would
pnpm --filter @rsc-testkit-examples/react test
pnpm --filter @rsc-testkit-examples/react dev   # runs the app itself
```

`src/framework` is the request handling of the [`@vitejs/plugin-rsc` starter](https://github.com/vitejs/vite-plugin-react/tree/main/packages/plugin-rsc/examples/starter/src/framework), copied under the MIT License. The code is unchanged apart from Oxfmt formatting and `oxlint-disable-next-line` comments on the lines that break this repository's lint rules. Its copyright notice is in [`src/framework/LICENSE`](src/framework/LICENSE). The tests do not use it: `rscTestkit()` sets up the server side on its own, so `vitest.config.mts` only adds `@vitejs/plugin-react` and `rscTestkit()`.

## Tests

| File                                                                                     | Can / Cannot | Shows                                                                                                                  |
| ---------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------- |
| [`render-async-server-component.test.tsx`](tests/render-async-server-component.test.tsx) | Can          | Rendering an async Server Component and passing props to it                                                            |
| [`client-components.test.tsx`](tests/client-components.test.tsx)                         | Can          | Clicking a Client Component rendered by a Server Component and its state                                               |
| [`client-filters-server-data.test.tsx`](tests/client-filters-server-data.test.tsx)       | Can          | A Client Component filtering and sorting a list it received as props from a Server Component that fetched it           |
| [`client-wraps-server-children.test.tsx`](tests/client-wraps-server-children.test.tsx)   | Can          | A Client Component (an accordion) wrapping Server Component children, rendered on the server even while closed         |
| [`client-context-provider.test.tsx`](tests/client-context-provider.test.tsx)             | Can          | A Client Context provider inside a Server Component, used by the Client Components below it                            |
| [`vi-mock-client-dependencies.test.tsx`](tests/vi-mock-client-dependencies.test.tsx)     | Can          | `vi.mock` for a module a Client Component uses (a browser SDK), with the Server Component running for real             |
| [`client-component-alone.test.tsx`](tests/client-component-alone.test.tsx)               | Can          | A Client Component on its own with RTL's `render`; one that needs an adapter's Contexts goes inside a Server Component |
| [`rerender-and-refresh.test.tsx`](tests/rerender-and-refresh.test.tsx)                   | Can          | `rerender` with new props (client state kept) and `refresh` with the same props                                        |
| [`suspense-and-streaming.test.tsx`](tests/suspense-and-streaming.test.tsx)               | Can          | Waiting for Suspense by default, and fallbacks first with `streaming`                                                  |
| [`server-action-form.test.tsx`](tests/server-action-form.test.tsx)                       | Can          | A form action with `useActionState` and `useFormStatus`, and the page rendered after the action                        |
| [`server-action-call.test.tsx`](tests/server-action-call.test.tsx)                       | Can          | Calling an action from `onClick`, using its return value, and the page rendered after it                               |
| [`server-action-error.test.tsx`](tests/server-action-error.test.tsx)                     | Can          | An error thrown by an action reaching the Client Component that called it                                              |
| [`mock-server-modules.test.tsx`](tests/mock-server-modules.test.tsx)                     | Can          | `rsc.mock` with `import()` and `importOriginal`, sharing a `vi.fn` with the server side                                |
| [`vi-mock-is-test-side-only.test.tsx`](tests/vi-mock-is-test-side-only.test.tsx)         | Cannot       | `vi.mock` replaces Client Components on the test side but not server modules (use `rsc.mock`)                          |
| [`msw.test.tsx`](tests/msw.test.tsx)                                                     | Can          | MSW for server-side `fetch`: `server.use`, a `PATCH` from an action, unhandled requests, `server.events`               |
| [`request-context.test.tsx`](tests/request-context.test.tsx)                             | Can          | The `request` option and `getRequestContext()` on the server side                                                      |
| [`cannot-call-server-components.test.tsx`](tests/cannot-call-server-components.test.tsx) | Cannot       | Calling a Server Component imported with `{ env: "react-server" }` directly                                            |
