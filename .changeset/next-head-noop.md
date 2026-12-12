---
"@rsc-testkit/next": patch
---

Replace `next/head` with the App Router entry of Next.js, which renders nothing. A Server Component that renders `<Head>` from `next/head` no longer fails with "Only plain objects, and a few built-ins, can be passed to Client Components", and behaves as in the App Router.
