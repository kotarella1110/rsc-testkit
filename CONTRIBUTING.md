# Contributing

Thanks for your interest in improving rsc-testkit. Bug reports, ideas and pull requests are all welcome.

By participating you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Report security issues privately as described in [SECURITY.md](SECURITY.md), not in public issues.

## Before you start

- For anything larger than a small fix, open an issue first so we can agree on the approach.
- The packages rely on unexported internals of Vite, Vitest, `@vitejs/plugin-rsc` and Next.js (see `src/internal/unstable` and `packages/next/src/internals`). When an upgrade breaks them, the upstream tests name the file to review; include their output in the issue.

## Setup

Use the Node.js version in `.node-version` (26) and the pnpm version in `packageManager` of `package.json`. Installs go through Takumi Guard (see [Registry](#registry)).

```sh
pnpm install                   # also installs the pre-commit hook (vp staged)
pnpm build                     # builds every package with tsdown
pnpm test                      # vitest run in every package and example
vp check                       # format, lint and type check
pnpm check-readmes             # compares each README.md with its README.ja.md
pnpm check-supply-chain        # checks the lockfile and the package manifests (see Registry)
pnpm check-consumer            # installs the packed tarballs into a temporary project and runs the public tests
pnpm check-upstream --latest   # runs the tests against the latest vite, vitest and @vitejs/plugin-rsc
pnpm check-upstream --min      # runs the tests against the lowest supported versions
pnpm check-upstream --next max # also runs the tests of @rsc-testkit/next and examples/next with another next
pnpm changeset                 # describes a change for the next release
```

`pnpm check-consumer` and `pnpm check-upstream` take `--help`. The examples and `check-consumer` use the built packages, so run `pnpm build` before testing them.

The repository uses [Vite+](https://viteplus.dev) (`vp`) for formatting, linting and type checking. Tests run with plain Vitest so that they use the same `vite` and `vitest` the packages declare as peers, and the packages build with tsdown. Do not import `vite-plus` from the source of the packages, and do not run `vp migrate` or `vp create` in this repository.

## Registry

Installs go through [Takumi Guard](https://github.com/flatt-security/setup-takumi-guard-npm) (`https://npm.flatt.tech`), a read-only npm proxy by GMO Flatt Security that blocks known-malicious packages. The committed `.npmrc` sets it as the registry for `pnpm install` on your machine, and CI sets it up with `flatt-security/setup-takumi-guard-npm` before installing. It needs no account.

- Keep only the `registry` line in `.npmrc`; put tokens in your user-level configuration
- Takumi Guard answers with tarball URLs on registry.npmjs.org, and pnpm records a few of them in the lockfile when it resolves them (client-only, for one). `pnpm check-supply-chain` reports them; run `pnpm check-supply-chain --fix` after adding a dependency to drop them, so the tarball is fetched through the registry again
- If `npm.flatt.tech` is down, install with `pnpm install --registry https://registry.npmjs.org/` and do not commit lockfile changes made that way. The lockfile must not record tarball URLs, so every tarball is fetched through the registry that is configured
- To check that a machine goes through it: `pnpm config get registry` prints `https://npm.flatt.tech/`, and `pnpm add @panda-guard/test-malicious` fails with a 403 in an empty directory that has the same `.npmrc`

## Security checks

CI scans the history for secrets with [gitleaks](https://github.com/gitleaks/gitleaks) (`secrets.yml`), audits the lockfile with `pnpm audit` (`audit.yml`), reviews new dependencies in pull requests (`dependency-review.yml`), runs CodeQL for the code and the workflows (`codeql.yml`) and OpenSSF Scorecard (`scorecard.yml`), and lints the workflows with actionlint and zizmor (`workflows.yml`). `pnpm check-supply-chain` checks that the lockfile fetches every package through the registry with an integrity hash and that no workspace package has install scripts. To scan for secrets locally, run `gitleaks git --redact .`.

## Supply chain settings

`pnpm-workspace.yaml` sets the pnpm 11 supply chain settings: a version must be one day old (`minimumReleaseAge`, strict), its trust evidence must not drop below earlier releases (`trustPolicy: no-downgrade`), transitive dependencies come only from the registry (`blockExoticSubdeps`), no dependency may run install scripts (`strictDepBuilds` with an empty `allowBuilds`), and engines are enforced (`engineStrict`). When `pnpm add` reports `ERR_PNPM_NO_MATURE_MATCHING_VERSION`, wait a day rather than excluding the package.

## Layout

- `packages/react` (`@rsc-testkit/react`) and `packages/next` (`@rsc-testkit/next`): the packages. Tests sit next to the source files
- `examples/*`: apps whose tests show what the packages can and cannot do. Add a test file there when you add or change a user-facing behavior
- `scripts/`: the checks above, written in TypeScript and run by Node with type stripping

### `@rsc-testkit/react`

`src/internal` is split by the process the code runs in.

| Directory  | Runs in                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------- |
| `main`     | Vitest's main process (the config plugin, the rsc-side Vite server, the socket relay)               |
| `worker`   | Test workers (the runner, mocks, `renderServer`)                                                    |
| `rsc`      | The rsc environment inside the worker (entry points for rendering and Server Actions)               |
| `shared`   | Constants, types and the request shapes between workers and the relay                               |
| `unstable` | Code relying on unexported internals of Vite, Vitest and plugin-rsc. Review it when upgrading those |

Tests sit next to the file they check (`relay.ts` and `relay.test.ts`). The file name decides the Vitest project:

| File name                  | Project        | Runs                                                                             |
| -------------------------- | -------------- | -------------------------------------------------------------------------------- |
| `*.test.tsx`               | `default`      | `renderServer` in jsdom with a test adapter                                      |
| `*.isolation.test.tsx`     | `isolate-test` | The same with `server: { isolation: "test" }`                                    |
| `*.node-modules.test.tsx`  | `node-modules` | Fixture packages from `src/__tests__/packages` installed into `src/node_modules` |
| `*.test.ts`                | `internal`     | Units of the main process and the worker in Node                                 |
| `*.upstream.test.{ts,tsx}` | `upstream`     | The upstream conventions that `src/internal/unstable` relies on                  |

Fixtures used by one test live in `__fixtures__/` next to it. Helpers, fixtures and project configs shared by several tests live in `src/__tests__/`. Neither is part of the build (`tsconfig.build.json` excludes them and no entry imports them).

To profile renders, run Vitest with `RSC_TESTKIT_PROFILE=<file>`. It writes the timing of each `renderServer` phase (prepare, loading on the rsc side, Flight, waiting for Client Components, RTL) as JSON Lines. It is not a public API.

### `@rsc-testkit/next`

Tests named `*.cache-components.test.tsx` run with a next.config that turns on `cacheComponents`, and tests named `*.no-lazy-barrel.test.tsx` run with `server.lazyBarrel: false`; the others run with the app in `src/__tests__/app`.

Code relying on unexported internals of Next.js is collected in `src/internals`, split by where the code runs: `server` (request stores, the incremental cache and the `"use cache"` scope), `main` (Vitest's main process: next.config, the App Router aliases and the AsyncLocalStorage modules of Next.js 16.3), `client` (the test side: router Contexts, the action queue and the resolution of react-server-dom-webpack to the copy in Next.js) and `shared` (used on both sides: route matching and installing AsyncLocalStorage before Next.js reads it). The tests in `src/internals` fail when a Next.js upgrade changes the internals the code there uses, and `src/internalsBoundary.test.ts` fails when a source file outside `src/internals` loads `next/dist`. `pnpm check-consumer` fails when a built declaration file imports `next/dist`, since types taken from there would break type checks with `skipLibCheck: false` when Next.js moves the file. `src/publicApi.test.ts` fails when Next.js adds a public API; classify it and update the tables in `docs/next/api-support.md`. `next/cache` is wrapped by listing its exports to record arguments, so `src/cache.exports.test.ts` fails when Next.js adds an export.

When you rely on another internal of Vite, Vitest, plugin-rsc or Next.js, put it in `src/internal/unstable` or `packages/next/src/internals` and add a test that fails when it changes.

## Scheduled runs

Two workflows run on a schedule as well as by hand (`workflow_dispatch`): Upstream (`upstream.yml`, on Mondays and Thursdays, the tests against new versions of vite, vitest, `@vitejs/plugin-rsc`, Next.js and Vite+, and against both ends of the peer ranges) and Audit (`audit.yml`, `pnpm audit`, also run on pushes to `main` that change the lockfile).

- When one of these runs fails, outside pull requests, a job opens an issue labeled `upstream-failure` or `audit-failure` (the label is created if missing), with the run URL, the failed jobs (the `check-upstream` options of the matrix) and the time. While that issue is open, later failures add a comment instead of another issue
- When a later run passes, the issue gets a comment with that run and is closed
- Pull request runs of Audit do not touch issues; the check on the pull request reports them
- GitHub turns off scheduled workflows in a public repository after 60 days without activity in it. Turn them on again from the Actions tab (select the workflow, then "Enable workflow"), or with `gh workflow enable upstream.yml` and `gh workflow enable audit.yml`, then start a run with "Run workflow" to check them

## Dependencies

Dependabot opens weekly pull requests for npm packages and GitHub Actions (`.github/dependabot.yml`), for versions at least seven days old. Malicious versions are usually taken down within days, and an update proposal can wait a week without blocking anyone; `minimumReleaseAge` stays at one day because it applies to every install and resolution, where a longer delay blocked resolving the pinned tools. It leaves the peer dependency ranges alone and does not move `next`, `vite` or `vitest` to a new major. The `next` range stays open to new minors (`^16.3.0`) so that a security fix released only in a newer minor of Next.js does not wait for a release of `@rsc-testkit/next`; the `--next max` run of `upstream.yml` notices a minor that breaks the adapter. Move to a new major of `next` by hand after `pnpm check-upstream --next <ver>` passes, and move the ends of the range in the matrix of `upstream.yml` with it. `@vitejs/plugin-rsc` is a dependency pinned to one version in both packages; Dependabot proposes new versions of it, minors and majors included, and CI runs the tests on them. Its pull requests need a changeset added by hand, since the pinned version is what users get. For a new minor, check that the `@vitejs/plugin-rsc` entry of the catalog in `pnpm-workspace.yaml` moved with the pins (move it by hand if not), and decide whether `--app-plugin-rsc` in `ci.yml` should follow.

## Changes and releases

Releases and the `CHANGELOG.md` of each package are generated by [Changesets](https://github.com/changesets/changesets). If your pull request changes a file that a package publishes, add a changeset:

```sh
pnpm changeset
```

While the versions are `0.x`, use `minor` for breaking changes and `patch` for the rest. A pull request that changes a published file of a package needs a changeset, which CI checks with `changeset status`. `changedFilePatterns` in `.changeset/config.json` lists those files: the source under `src` other than tests and fixtures, the READMEs, `LICENSE`, `package.json`, `tsdown.config.ts` and `tsconfig.build.json`. A change that users can notice gets a changeset with a bump and a sentence for the changelog; one they cannot notice, such as a refactor, gets an empty one (`pnpm changeset --empty`). A pull request that changes only other files, such as `docs/`, tests, examples, CI, the lockfile or the repository settings, needs no changeset. The patterns are relative to each package, so CI does not see a change to the root `tsconfig.base.json` or to the versions of the build tools, although both change `dist`; add a changeset to such a pull request by hand. Keep the patterns in step when a package starts to publish another file. Do not edit version numbers or changelogs by hand; the Version Packages pull request does that. All `@rsc-testkit/*` packages share one version (`fixed` in `.changeset/config.json`): a changeset for one package releases them all, at the largest bump among them, so `@rsc-testkit/react` and `@rsc-testkit/next` of the same version always go together.

## Releasing

Releases use npm's [staged publishing](https://docs.npmjs.com/cli/commands/npm-stage): CI stages a version, and it becomes public only when a maintainer approves it with two-factor authentication.

1. The Release workflow (`release.yml`) keeps the Version Packages pull request up to date. Merge it when the release is ready. The Check job skips `changeset status` on that pull request, since it consumes the changesets
2. On that push to `main`, no changesets are left, and changesets/action runs `pnpm release` as its publish script. It builds the packages, packs each public package with `pnpm pack` (which replaces the `workspace:` and `catalog:` ranges) and runs `npm stage publish` on the tarball with provenance, against registry.npmjs.org. Only versions that this push changed and that are not published are staged: a staged version cannot be seen without a session, and the OIDC tokens of trusted publishing cannot run `npm stage list`. Later pushes leave a staged version waiting for approval. If staging fails, re-run the workflow of the push that changed the version. The job summary lists what was staged
3. For each version it staged, the script records a git-tag event for changesets/action, which then pushes the tag (`@rsc-testkit/react@0.2.0`, for example) and creates a GitHub Release whose body is the version's section of the package's `CHANGELOG.md`. Tags and Releases are therefore created when a version is staged, before it is approved and public
4. Approve each staged version: `npm stage list @rsc-testkit/react`, then `npm stage approve <stage-id>`, or under Staged Packages on npmjs.com
5. After approving, check that the version shows its provenance on npmjs.com (or with `npm audit signatures` in a project that installs it), and that its GitHub Release points at the commit of the merged Version Packages pull request and shows the right changelog
6. If you reject a staged version instead (`npm stage reject <stage-id>`), delete its GitHub Release and its tag (`gh release delete <tag> --cleanup-tag`), so that no Release describes a version that was never published

The Release workflow stages and authenticates only with npm's trusted publishing (OIDC; the job has `id-token: write`). No token is used, so a misconfigured trusted publisher fails the stage instead of being hidden by a fallback. Each package on npmjs.com has a trusted publisher for repository `kotarella1110/rsc-testkit` and workflow `release.yml` that allows only `npm stage publish`, and its Publishing access is "Require two-factor authentication and disallow bypass 2fa tokens". A newly created trusted publisher must stage and get approved once within two days, or npm disables it; delete and recreate it then.

The first release (0.1.0) was staged with a stage-only granular access token, since a trusted publisher can only be added to a package that exists. Staging the new packages created them, and npm keeps a placeholder `0.0.0-stage` version for each.

The tags and Releases of 0.1.0 were not created by CI; they are made by hand.

## Pull requests

- Keep each pull request focused on one change.
- Use [Conventional Commits](https://www.conventionalcommits.org) for commit messages and pull request titles, for example `fix: keep the request context in Server Actions`.
- Make sure CI passes.

Use English for code, comments, test names, commit messages and error messages. Comments explain why the code takes its approach, not what it does.

## READMEs

The root and each package have an English `README.md` and a Japanese `README.ja.md`. When you change one, change the other in the same commit. Code blocks are the same in both, comments and labels included. `pnpm check-readmes`, run in CI, fails when a pair differs in the number and levels of headings, in the code blocks or in the number of tables, and names the lines.

Package READMEs are shown on npm, where relative links break: link with absolute URLs (`https://github.com/kotarella1110/rsc-testkit/...`). Keep developer information here rather than in the READMEs.

The package READMEs stay short (install, setup, an example, the main usage and the limitations) and link to `docs/`, which holds the details in English only and is read on GitHub. Links inside `docs/` are relative. CI checks every link in the Markdown files of the repository with lychee, including the headings they point to.

## Repository settings (for maintainers)

Workflows in `.github/workflows` assume these settings on GitHub. They are not stored in the repository:

- **Rulesets for `main`**: require pull requests, the CI, Secrets, CodeQL and Dependency review checks, linear history and signed commits; block force pushes and deletion
- **Actions**: allow only actions pinned to a full commit SHA ("Require actions to be pinned to a full-length commit SHA"), set the default `GITHUB_TOKEN` permission to read-only, and allow GitHub Actions to create pull requests (for the Version Packages pull request)
- **Code security**: Dependabot alerts and security updates, Dependabot version updates (`.github/dependabot.yml`), secret scanning with push protection, code scanning (CodeQL, Scorecard uploads), and private vulnerability reporting
- **npm**: the trusted publishers and the publishing access described in [Releasing](#releasing). No npm token is stored in GitHub
