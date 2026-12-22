---
"@rsc-testkit/react": patch
---

When an error boundary that an adapter adds in `wrapUI` mounts the rendered tree again, show what was last rendered (after `refresh`, `rerender` or a Server Action) instead of the first render.
