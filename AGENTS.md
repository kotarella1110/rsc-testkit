# AGENTS.md

Notes for coding agents working in this repository. The details are in [CONTRIBUTING.md](./CONTRIBUTING.md); this file only points to them.

## Layout

- `packages/react`: `@rsc-testkit/react`, the Vitest plugin and `renderServer`
- `packages/next`: `@rsc-testkit/next`, the Next.js App Router adapter
- `examples/react`, `examples/next`: apps whose tests show what the packages can and cannot do
- `scripts/`: repository checks in TypeScript, run by Node with type stripping

## Commands

Use the Node.js version in `.node-version` and pnpm. Installs go through Takumi Guard, set in `.npmrc` ([Registry](./CONTRIBUTING.md#registry)).

```sh
pnpm install
pnpm build                 # needed before pnpm test: the examples and check-consumer use the built packages
pnpm test
vp check                   # format, lint and type check
pnpm check-readmes
pnpm check-supply-chain    # --fix drops tarball URLs from the lockfile
pnpm check-consumer
pnpm check-upstream --latest
```

## Rules

- Do not import `vite-plus` from the source of the packages. Do not run `vp migrate` or `vp create` in this repository
- Write code, comments, test names, commit messages and error messages in English. Comments only say why the code takes its approach
- Use Conventional Commits. Add a changeset (`pnpm changeset`) when a published file of a package changes, an empty one (`pnpm changeset --empty`) if users cannot notice the change ([Changes and releases](./CONTRIBUTING.md#changes-and-releases))
- When you change a `README.md`, change its `README.ja.md` in the same commit ([READMEs](./CONTRIBUTING.md#readmes))
- Put tests next to the source file. The file name picks the Vitest project ([Layout](./CONTRIBUTING.md#layout))
- Code that relies on internals of Vite, Vitest, `@vitejs/plugin-rsc` or Next.js goes in `packages/react/src/internal/unstable` or `packages/next/src/internals`, with a test that fails when the internal changes
- Do not leave tarball URLs in `pnpm-lock.yaml`; run `pnpm check-supply-chain --fix` after adding a dependency

## Before finishing a change

Run `vp check`, `pnpm build`, `pnpm test`, `pnpm check-readmes` and `pnpm check-supply-chain`. For changes to the public API or the package contents, also run `pnpm check-consumer`. For changes in the upstream internals, also run `pnpm check-upstream --latest` and `--min`, and for the internals of Next.js `pnpm check-upstream --next min` and `--next max`.
