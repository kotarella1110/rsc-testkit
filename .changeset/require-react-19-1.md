---
"@rsc-testkit/react": patch
---

Require `react` and `react-dom` 19.1 or later. The supported versions of `@vitejs/plugin-rsc` bundle react-server-dom 19.3, which rejects elements created by React 19.0 (they lack `_debugStack` and `_debugTask`), so rendering failed with React 19.0 although the peer range allowed it.
