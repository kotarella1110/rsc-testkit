import { AsyncLocalStorage } from "node:async_hooks";
import { globalKey } from "./constants.ts";

// The worker setup and the rsc entry are evaluated by different module graphs (and from dist in installed packages), so they share one storage through globalThis
const g = globalThis as {
  [key: symbol]: AsyncLocalStorage<true> | undefined;
};
const KEY = globalKey("serverScope");

const serverScope = (g[KEY] ??= new AsyncLocalStorage<true>());

export function runOnServer<T>(run: () => T) {
  return serverScope.run(true, run);
}

export function isOnServer() {
  return serverScope.getStore() === true;
}
