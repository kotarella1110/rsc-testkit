# @rsc-testkit/next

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
