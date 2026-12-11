---
"@rsc-testkit/react": minor
"@rsc-testkit/next": minor
---

`@vitejs/plugin-rsc` is now a dependency pinned to 0.5.41 instead of a peer dependency. Remove it from your `devDependencies` unless your app uses it itself: install with `npm install --save-dev @rsc-testkit/react` (and `@rsc-testkit/next`). The packages rely on internals of plugin-rsc, so they now choose its version. An app's own plugin-rsc, of any version, can stay installed: while the tests run, every import of plugin-rsc resolves to the copy of the packages.
