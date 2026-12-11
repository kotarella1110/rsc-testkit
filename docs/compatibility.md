# Compatibility

Both packages are experimental (0.x). `@rsc-testkit/react` relies on unexported internals of Vite, Vitest and `@vitejs/plugin-rsc`, and `@rsc-testkit/next` on those of Next.js; the versions below are the ones the tests ran against.

## Node.js

Both packages support Node.js `^24.0.0 || >=26.0.0`. CI runs the tests on Ubuntu with Node.js 24 and 26.

## Tested versions

The Upstream workflow runs the tests against the lowest and the latest versions of each peer range (`pnpm check-upstream`; see [CONTRIBUTING.md](../CONTRIBUTING.md#scheduled-runs)).

| Package                  | Range                 | Lowest tested | Latest tested | Used by                                  |
| ------------------------ | --------------------- | ------------- | ------------- | ---------------------------------------- |
| `next`                   | `^16.3.0`             | 16.3.0        | 16.5.1        | `@rsc-testkit/next`                      |
| `@vitejs/plugin-rsc`     | `0.5.41` (dependency) | 0.5.41        | 0.5.41        | both                                     |
| `react`, `react-dom`     | `^19.1.0`             | 19.1.0        | 19.3.1        | both (`react-dom`: `@rsc-testkit/react`) |
| `vite`                   | `^8.0.0`              | 8.0.0         | 8.4.2         | both                                     |
| `vitest`                 | `^5.0.4`              | 5.0.4         | 5.1.2         | both                                     |
| `@testing-library/react` | `^16.0.0`             | 16.3.3        | 16.3.3        | `@rsc-testkit/react`                     |

- `@vitejs/plugin-rsc` is a dependency of both packages, pinned to 0.5.41; you do not install it. An app built on plugin-rsc (Waku, React Router RSC, a plain Vite RSC app) keeps its own copy, of any version: while the tests run, every import of plugin-rsc resolves to the copy of the packages. `pnpm check-upstream --set @vitejs/plugin-rsc@<ver>` runs the tests with another version. For reference, 0.5.35 to 0.5.41 pass; 0.5.34 and earlier bundle react-server-dom 19.2, which drops the `cause` of errors thrown on the server, and 0.5.30 and earlier lack the server reference API the plugin uses
- `react` 19.0 does not work: plugin-rsc 0.5.41 bundles react-server-dom 19.3, which rejects elements created by React 19.0 (they lack `_debugStack` and `_debugTask`)
- With `vitest` 5.0.0 to 5.0.3, Vitest found no test files in the projects of this repository, so the peer range starts at 5.0.4
- The `next` range is open to new minors of Next.js 16, so that a security fix released only in a newer minor can be installed. A minor newer than the latest tested version has not been run yet; the Upstream workflow runs the latest one twice a week and opens an issue when it fails
- Next.js 16.3 runs with a few adapters over its internals; the APIs added in 16.4 (`navigation` and `prefetch` of `next/cache`) are missing there, as in Next.js itself

## Not supported

These fail and are outside the peer ranges:

- Next.js 15 and earlier: the App Router internals and APIs the adapter uses (`NavigationPromisesContext`, `updateTag`, `refresh` and others) arrived in Next.js 16
- Next.js 16.0 to 16.2: the request store and the router action queue are created differently, and `redirect()` inside an Action is not recognized as one under jsdom
- Vite 7: the plugin reads the JSX options from `oxc`, which Vite 7 does not use
- Vitest 4: the plugin uses `defineCacheKeyGenerator`, added in Vitest 5
