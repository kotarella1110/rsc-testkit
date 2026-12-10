---
"@rsc-testkit/react": patch
---

Give server code Node's `FormData`, `File` and `Blob` while it renders or runs a Server Action, and pass files in Server Action arguments as Node's `File` with their name, type and contents. A `FormData` built in a Server Action can now be sent with `fetch`, which failed under the jsdom environment.
