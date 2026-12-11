---
"@rsc-testkit/next": patch
---

The published type declarations no longer import from `next/dist`, so type checks with `skipLibCheck: false` do not depend on where Next.js keeps its files. `ResponseCookie` is now taken from `next/server` and stays the same type.
