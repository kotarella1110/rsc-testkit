import { AsyncLocalStorage } from "node:async_hooks";

// Next.js creates its AsyncLocalStorage from globalThis.AsyncLocalStorage when the module is first evaluated and keeps one per version on globalThis.
// Evaluated without it, a no-op stand-in is used for good. Set here rather than by loading next/dist/server/node-environment-baseline,
// whose path is not an API of Next.js and which also installs WebSocket, which nothing here needs
export function installAsyncLocalStorage() {
  const g = globalThis as { AsyncLocalStorage?: unknown };
  if (typeof g.AsyncLocalStorage !== "function") g.AsyncLocalStorage = AsyncLocalStorage;
}
