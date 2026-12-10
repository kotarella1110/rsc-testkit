# Security policy

## Supported versions

While the packages are 0.x, only the latest minor release of `@rsc-testkit/react` and `@rsc-testkit/next` receives security fixes.

## Reporting a vulnerability

Please do not open a public issue for security problems.

Report them through [GitHub's private vulnerability reporting](https://github.com/kotarella1110/rsc-testkit/security/advisories/new). Include the package and version, the versions of Vite, Vitest, `@vitejs/plugin-rsc`, React and Next.js, steps to reproduce and the impact you expect.

You can expect an initial response within 7 days. Once a fix is released, the advisory will be published with credit to the reporter unless you prefer otherwise.

## Scope

The packages run inside your test process with the permissions of Vitest. Reports about running untrusted test files are out of scope; reports about the packages exposing data or running code they should not, such as through the socket between Vitest's main process and its workers, are in scope.
