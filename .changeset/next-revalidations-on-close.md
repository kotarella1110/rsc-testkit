---
"@rsc-testkit/next": patch
---

On Next.js 16.5 and later, `revalidateTag()`, `revalidatePath()` and `updateTag()` that an Action calls after it returns, while its response is still streaming, now invalidate the cache when the response closes, as Next.js does. Await `after` of the Action's request record before rendering again to see the new data. Before this fix, such calls were recorded in `revalidatedTags` and `revalidatedPaths` but the cache kept the old entries.
