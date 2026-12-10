---
"@rsc-testkit/react": patch
---

When the installed `@vitejs/plugin-rsc` no longer exposes the internal that resolves Server Action reference keys, fail with an error that names the plugin-rsc version, instead of a bare `TypeError`.
