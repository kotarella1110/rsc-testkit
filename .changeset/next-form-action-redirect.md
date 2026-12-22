---
"@rsc-testkit/next": patch
---

Keep the page rendered when a Server Action ends with `redirect()` and React passes the rejection to an error boundary (`<form action>`, `formAction`, `useActionState`, or an Action awaited without catching in `startTransition` of `useTransition`). The navigation was recorded, but the error reached the root boundary of `renderServer` and the rendered tree disappeared. The tree is now mounted again, so client state under it (`useState`, uncontrolled inputs) resets, as Next's `RedirectBoundary` does for its segment.
