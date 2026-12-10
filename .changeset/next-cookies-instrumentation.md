---
"@rsc-testkit/next": patch
---

Document that `request.cookies` takes decoded values that reach the server in a `Cookie` header Next encodes again, so `headers().get("cookie")` can differ from the raw header a browser sends, and that `register()` of `instrumentation.ts` is not called.
