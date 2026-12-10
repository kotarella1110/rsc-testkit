# Compatibility

Both packages are experimental (0.x). `@rsc-testkit/react` relies on unexported internals of Vite, Vitest and `@vitejs/plugin-rsc`, and `@rsc-testkit/next` on those of Next.js; the versions below are the ones the tests ran against.

## Node.js

Both packages support Node.js `^24.0.0 || >=26.0.0`. CI runs the tests on Ubuntu with Node.js 24 and 26.

## @rsc-testkit/react

The tests run against the lowest and the latest versions of the packages whose internals the plugin relies on.

| Package                  | Lowest tested | Latest tested |
| ------------------------ | ------------- | ------------- |
| `vite`                   | 8.0.0         | 8.4.2         |
| `vitest`                 | 5.0.4         | 5.1.2         |
| `@vitejs/plugin-rsc`     | 0.5.36        | 0.5.41        |
| `react`, `react-dom`     | 19.3.1        | 19.3.1        |
| `@testing-library/react` | 16.3.3        | 16.3.3        |

With `vitest` 5.0.0 to 5.0.3, Vitest found no test files in the projects of this repository, so the peer range starts at 5.0.4.

## @rsc-testkit/next

Tested with `next` 16.4.6. Tests of the repository fail when a Next.js release changes the internals the adapter relies on or adds a public API.
