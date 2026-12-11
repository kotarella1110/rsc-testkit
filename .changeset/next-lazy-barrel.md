---
"@rsc-testkit/next": patch
---

`nextAdapter()` turns on `server.lazyBarrel` by default, so the server side does not load or evaluate the modules of a barrel file free of side effects that an import does not use, as Next.js does in `next dev` and `next build`. Turn it off with `rscTestkit({ server: { lazyBarrel: false } })`.
