---
"@rsc-testkit/react": patch
---

`server.lazyBarrel` now follows a binding whose name is the string `"*"`, re-exported (`export { "*" as x } from`) or imported and exported again (`import { "*" as x } from`, then `export { x }`), instead of taking it for a namespace and leaving the import through the barrel.
