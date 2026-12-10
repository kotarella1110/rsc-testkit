---
"@rsc-testkit/next": patch
---

Keep `usePathname` and `useSearchParams` on the old URL when `history.pushState` or `replaceState` runs in the same task as `router.push` or `router.replace` (nuqs with `shallow: false`), as Next.js does until the server's render arrives. Effects that depend on them no longer run once more with the old props.
