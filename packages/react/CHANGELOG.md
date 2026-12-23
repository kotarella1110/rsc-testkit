# @rsc-testkit/react

## 0.2.3

### Patch Changes

- [#56](https://github.com/kotarella1110/rsc-testkit/pull/56) [`ae0277e`](https://github.com/kotarella1110/rsc-testkit/commit/ae0277ef50db5d78e6133e6a8d4ce572943792dd) Thanks [@kotarella1110](https://github.com/kotarella1110)! - When an error boundary that an adapter adds in `wrapUI` mounts the rendered tree again, show what was last rendered (after `refresh`, `rerender` or a Server Action) instead of the first render.

## 0.2.2

No changes in this release.

## 0.2.1

### Patch Changes

- [#39](https://github.com/kotarella1110/rsc-testkit/pull/39) [`88886d0`](https://github.com/kotarella1110/rsc-testkit/commit/88886d00189d433550c4dc7e94be54b1d6e7ef15) Thanks [@kotarella1110](https://github.com/kotarella1110)! - `server.lazyBarrel` now follows a binding whose name is the string `"*"`, re-exported (`export { "*" as x } from`) or imported and exported again (`import { "*" as x } from`, then `export { x }`), instead of taking it for a namespace and leaving the import through the barrel.

## 0.2.0

### Minor Changes

- [#31](https://github.com/kotarella1110/rsc-testkit/pull/31) [`bd012dc`](https://github.com/kotarella1110/rsc-testkit/commit/bd012dcb5440b4fd527283e735a4da572f4711cf) Thanks [@kotarella1110](https://github.com/kotarella1110)! - `@vitejs/plugin-rsc` is now a dependency pinned to 0.5.41 instead of a peer dependency. Remove it from your `devDependencies` unless your app uses it itself: install with `npm install --save-dev @rsc-testkit/react` (and `@rsc-testkit/next`). The packages rely on internals of plugin-rsc, so they now choose its version. An app's own plugin-rsc, of any version, can stay installed: while the tests run, every import of plugin-rsc resolves to the copy of the packages.

### Patch Changes

- [#30](https://github.com/kotarella1110/rsc-testkit/pull/30) [`acf810d`](https://github.com/kotarella1110/rsc-testkit/commit/acf810df0641c948b641bac607eb91f262525a4b) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Require `react` and `react-dom` 19.1 or later. The supported versions of `@vitejs/plugin-rsc` bundle react-server-dom 19.3, which rejects elements created by React 19.0 (they lack `_debugStack` and `_debugTask`), so rendering failed with React 19.0 although the peer range allowed it.

## 0.1.3

### Patch Changes

- [#21](https://github.com/kotarella1110/rsc-testkit/pull/21) [`971a620`](https://github.com/kotarella1110/rsc-testkit/commit/971a6209ac5381d4330b07a50c474553637c4d9d) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Add `server.lazyBarrel`, the same idea as the "lazy barrel" of Rspack and Rolldown. When a barrel file is declared free of side effects by the `sideEffects` field of its `package.json`, the modules it re-exports that an import does not use are not loaded or evaluated on the server side, as in Next.js. A hook module that calls `createContext()` at the top level no longer fails a Server Component that only imports a helper from the same barrel. It is off unless an adapter turns it on, and `server.lazyBarrel` overrides the adapter. The transform cache now also checks the files read for it, so a barrel changed in a linked workspace package transforms its importers again.

- [#27](https://github.com/kotarella1110/rsc-testkit/pull/27) [`d61160c`](https://github.com/kotarella1110/rsc-testkit/commit/d61160ce4aa74804cdd972054f7fd2caebda94d8) Thanks [@kotarella1110](https://github.com/kotarella1110)! - When the installed `@vitejs/plugin-rsc` no longer exposes the internal that resolves Server Action reference keys, fail with an error that names the plugin-rsc version, instead of a bare `TypeError`.

## 0.1.2

### Patch Changes

- [#18](https://github.com/kotarella1110/rsc-testkit/pull/18) [`218ab41`](https://github.com/kotarella1110/rsc-testkit/commit/218ab417a18bd0a4a4a5795a2a1e965f562734b6) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Add the tagline to the README.

- [#20](https://github.com/kotarella1110/rsc-testkit/pull/20) [`308c992`](https://github.com/kotarella1110/rsc-testkit/commit/308c9929a827dcdd3c5b44b4d0bdb7bd6d1e2849) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Give server code Node's `FormData`, `File` and `Blob` while it renders or runs a Server Action, and pass files in Server Action arguments as Node's `File` with their name, type and contents. A `FormData` built in a Server Action can now be sent with `fetch`, which failed under the jsdom environment.

## 0.1.1

### Patch Changes

- [#11](https://github.com/kotarella1110/rsc-testkit/pull/11) [`3d3e42c`](https://github.com/kotarella1110/rsc-testkit/commit/3d3e42c2ac5198b0aafc014f3e7d506d318be730) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Add the logo to the README.

## 0.1.0

### Minor Changes

- [`5c29291`](https://github.com/kotarella1110/rsc-testkit/commit/5c292913b1c20ebda4320cb955f7228f13aee778) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Initial experimental release. While 0.x, minor releases may break the API.
