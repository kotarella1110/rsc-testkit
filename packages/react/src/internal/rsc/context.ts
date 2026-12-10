import { AsyncLocalStorage } from "node:async_hooks";
import { globalKey } from "../shared/constants.ts";

// User modules are re-evaluated per file, so a single AsyncLocalStorage lives on globalThis
const g = globalThis as {
  [key: symbol]: AsyncLocalStorage<unknown> | undefined;
};
const KEY = globalKey("request");

export const requestContextStorage = (g[KEY] ??= new AsyncLocalStorage<unknown>());
