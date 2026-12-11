---
"@rsc-testkit/next": patch
---

Read the digests of `redirect()`, `notFound()`, `forbidden()` and `unauthorized()` with one parser on the server and the test side, following the checks of Next.js. A digest that Next.js does not accept, such as `NEXT_HTTP_ERROR_FALLBACK;500`, is no longer turned into a `NextHttpError` or `NextRedirectError`; errors thrown by Next.js behave as before.
