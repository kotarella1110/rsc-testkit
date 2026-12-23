# @rsc-testkit/next

## 0.2.3

### Patch Changes

- [#56](https://github.com/kotarella1110/rsc-testkit/pull/56) [`ae0277e`](https://github.com/kotarella1110/rsc-testkit/commit/ae0277ef50db5d78e6133e6a8d4ce572943792dd) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Keep the page rendered when a Server Action ends with `redirect()` and React passes the rejection to an error boundary (`<form action>`, `formAction`, `useActionState`, or an Action awaited without catching in `startTransition` of `useTransition`). The navigation was recorded, but the error reached the root boundary of `renderServer` and the rendered tree disappeared. The tree is now mounted again, so client state under it (`useState`, uncontrolled inputs) resets, as Next's `RedirectBoundary` does for its segment.
- Updated dependencies [[`ae0277e`](https://github.com/kotarella1110/rsc-testkit/commit/ae0277ef50db5d78e6133e6a8d4ce572943792dd)]:
  - @rsc-testkit/react@0.2.3

## 0.2.2

### Patch Changes

- [#42](https://github.com/kotarella1110/rsc-testkit/pull/42) [`19df90a`](https://github.com/kotarella1110/rsc-testkit/commit/19df90a3221572b2684741c40bc7a38044212faf) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Read the digests of `redirect()`, `notFound()`, `forbidden()` and `unauthorized()` with one parser on the server and the test side, following the checks of Next.js. A digest that Next.js does not accept, such as `NEXT_HTTP_ERROR_FALLBACK;500`, is no longer turned into a `NextHttpError` or `NextRedirectError`; errors thrown by Next.js behave as before.

- [#48](https://github.com/kotarella1110/rsc-testkit/pull/48) [`f205bcc`](https://github.com/kotarella1110/rsc-testkit/commit/f205bccbe42642a6abbce3efc5d0d1f61ce025b2) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Replace `next/head` with the App Router entry of Next.js, which renders nothing. A Server Component that renders `<Head>` from `next/head` no longer fails with "Only plain objects, and a few built-ins, can be passed to Client Components", and behaves as in the App Router.

- [#44](https://github.com/kotarella1110/rsc-testkit/pull/44) [`66cbf26`](https://github.com/kotarella1110/rsc-testkit/commit/66cbf26e00b427190620ea9bcb2d1f9b84e43bc8) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Put `AsyncLocalStorage` on `globalThis` without loading `next/dist/server/node-environment-baseline`. Nothing changes for users.

- [#40](https://github.com/kotarella1110/rsc-testkit/pull/40) [`6f5b0d3`](https://github.com/kotarella1110/rsc-testkit/commit/6f5b0d34d3680b02ef2d5e834295dfa4499a8800) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Move the code that relies on internals of Next.js into one directory of its own. Nothing changes for users.

- [#43](https://github.com/kotarella1110/rsc-testkit/pull/43) [`61b2b14`](https://github.com/kotarella1110/rsc-testkit/commit/61b2b14825accc2ea44ce38c6bbbd73e099b13e0) Thanks [@kotarella1110](https://github.com/kotarella1110)! - The published type declarations no longer import from `next/dist`, so type checks with `skipLibCheck: false` do not depend on where Next.js keeps its files. `ResponseCookie` is now taken from `next/server` and stays the same type.

- [#50](https://github.com/kotarella1110/rsc-testkit/pull/50) [`3b63a0c`](https://github.com/kotarella1110/rsc-testkit/commit/3b63a0c7f16a3f315ae8fe8e92a8bab9872331e9) Thanks [@kotarella1110](https://github.com/kotarella1110)! - On Next.js 16.5 and later, `revalidateTag()`, `revalidatePath()` and `updateTag()` that an Action calls after it returns, while its response is still streaming, now invalidate the cache when the response closes, as Next.js does. Await `after` of the Action's request record before rendering again to see the new data. Before this fix, such calls were recorded in `revalidatedTags` and `revalidatedPaths` but the cache kept the old entries.

- [#41](https://github.com/kotarella1110/rsc-testkit/pull/41) [`b2f78f7`](https://github.com/kotarella1110/rsc-testkit/commit/b2f78f7528c0e2c7be3a7bffaf420f9c3d0841cf) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Read the actions of the Next.js router only inside the internals directory. Nothing changes for users.
- Updated dependencies []:
  - @rsc-testkit/react@0.2.2

## 0.2.1

### Patch Changes

- [#34](https://github.com/kotarella1110/rsc-testkit/pull/34) [`4f918c6`](https://github.com/kotarella1110/rsc-testkit/commit/4f918c604a20f6810954699595913c0e17b4eba9) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Allow every Next.js 16 release from 16.3 (`next` `^16.3.0`), so that a security fix released only in a newer minor of Next.js can be installed without waiting for a release of `@rsc-testkit/next`.
- Updated dependencies [[`88886d0`](https://github.com/kotarella1110/rsc-testkit/commit/88886d00189d433550c4dc7e94be54b1d6e7ef15)]:
  - @rsc-testkit/react@0.2.1

## 0.2.0

### Minor Changes

- [#31](https://github.com/kotarella1110/rsc-testkit/pull/31) [`bd012dc`](https://github.com/kotarella1110/rsc-testkit/commit/bd012dcb5440b4fd527283e735a4da572f4711cf) Thanks [@kotarella1110](https://github.com/kotarella1110)! - `@vitejs/plugin-rsc` is now a dependency pinned to 0.5.41 instead of a peer dependency. Remove it from your `devDependencies` unless your app uses it itself: install with `npm install --save-dev @rsc-testkit/react` (and `@rsc-testkit/next`). The packages rely on internals of plugin-rsc, so they now choose its version. An app's own plugin-rsc, of any version, can stay installed: while the tests run, every import of plugin-rsc resolves to the copy of the packages.

### Patch Changes

- [#30](https://github.com/kotarella1110/rsc-testkit/pull/30) [`acf810d`](https://github.com/kotarella1110/rsc-testkit/commit/acf810df0641c948b641bac607eb91f262525a4b) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Support Next.js 16.3 and 16.5 as well as 16.4 (`next` `>=16.3.0 <16.6.0`), and require `react` 19.1 or later, as `@rsc-testkit/react` does.
- Updated dependencies [[`bd012dc`](https://github.com/kotarella1110/rsc-testkit/commit/bd012dcb5440b4fd527283e735a4da572f4711cf), [`acf810d`](https://github.com/kotarella1110/rsc-testkit/commit/acf810df0641c948b641bac607eb91f262525a4b)]:
  - @rsc-testkit/react@0.2.0

## 0.1.3

### Patch Changes

- [#22](https://github.com/kotarella1110/rsc-testkit/pull/22) [`01323da`](https://github.com/kotarella1110/rsc-testkit/commit/01323daac706c81d4cffc603e7a3bacecda7f880) Thanks [@kotarella1110](https://github.com/kotarella1110)! - `nextAdapter()` turns on `server.lazyBarrel` by default, so the server side does not load or evaluate the modules of a barrel file free of side effects that an import does not use, as Next.js does in `next dev` and `next build`. Turn it off with `rscTestkit({ server: { lazyBarrel: false } })`.
- Updated dependencies [[`971a620`](https://github.com/kotarella1110/rsc-testkit/commit/971a6209ac5381d4330b07a50c474553637c4d9d), [`d61160c`](https://github.com/kotarella1110/rsc-testkit/commit/d61160ce4aa74804cdd972054f7fd2caebda94d8)]:
  - @rsc-testkit/react@0.1.3

## 0.1.2

### Patch Changes

- [#19](https://github.com/kotarella1110/rsc-testkit/pull/19) [`aab6691`](https://github.com/kotarella1110/rsc-testkit/commit/aab669133aa52ce2eaafab8fc8ef4e64dfe0171d) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Keep `usePathname` and `useSearchParams` on the old URL when `history.pushState` or `replaceState` runs in the same task as `router.push` or `router.replace` (nuqs with `shallow: false`), as Next.js does until the server's render arrives. Effects that depend on them no longer run once more with the old props.

- [#18](https://github.com/kotarella1110/rsc-testkit/pull/18) [`218ab41`](https://github.com/kotarella1110/rsc-testkit/commit/218ab417a18bd0a4a4a5795a2a1e965f562734b6) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Add the tagline to the README.
- Updated dependencies [[`218ab41`](https://github.com/kotarella1110/rsc-testkit/commit/218ab417a18bd0a4a4a5795a2a1e965f562734b6), [`308c992`](https://github.com/kotarella1110/rsc-testkit/commit/308c9929a827dcdd3c5b44b4d0bdb7bd6d1e2849)]:
  - @rsc-testkit/react@0.1.2

## 0.1.1

### Patch Changes

- [#11](https://github.com/kotarella1110/rsc-testkit/pull/11) [`3d3e42c`](https://github.com/kotarella1110/rsc-testkit/commit/3d3e42c2ac5198b0aafc014f3e7d506d318be730) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Add the logo to the README.
- Updated dependencies [[`3d3e42c`](https://github.com/kotarella1110/rsc-testkit/commit/3d3e42c2ac5198b0aafc014f3e7d506d318be730)]:
  - @rsc-testkit/react@0.1.1

## 0.1.0

### Minor Changes

- [`5c29291`](https://github.com/kotarella1110/rsc-testkit/commit/5c292913b1c20ebda4320cb955f7228f13aee778) Thanks [@kotarella1110](https://github.com/kotarella1110)! - Initial experimental release. While 0.x, minor releases may break the API.

### Patch Changes

- Updated dependencies [[`5c29291`](https://github.com/kotarella1110/rsc-testkit/commit/5c292913b1c20ebda4320cb955f7228f13aee778)]:
  - @rsc-testkit/react@0.1.0
