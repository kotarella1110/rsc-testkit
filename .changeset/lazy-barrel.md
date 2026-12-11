---
"@rsc-testkit/react": patch
---

Add `server.lazyBarrel`, the same idea as the "lazy barrel" of Rspack and Rolldown. When a barrel file is declared free of side effects by the `sideEffects` field of its `package.json`, the modules it re-exports that an import does not use are not loaded or evaluated on the server side, as in Next.js. A hook module that calls `createContext()` at the top level no longer fails a Server Component that only imports a helper from the same barrel. It is off unless an adapter turns it on, and `server.lazyBarrel` overrides the adapter. The transform cache now also checks the files read for it, so a barrel changed in a linked workspace package transforms its importers again.
