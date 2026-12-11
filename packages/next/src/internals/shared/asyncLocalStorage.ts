import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Next.js creates its AsyncLocalStorage from globalThis.AsyncLocalStorage when the module is first evaluated and keeps one per version on globalThis.
// Evaluated without it, a no-op stand-in is used for good
export function installAsyncLocalStorage() {
  // oxlint-disable-next-line import/no-unassigned-import -- Loaded for its side effect of installing AsyncLocalStorage before Next.js reads it
  require("next/dist/server/node-environment-baseline");
}
