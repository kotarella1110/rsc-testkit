import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, describe, expect, test } from "vitest";
import { installAsyncLocalStorage } from "./asyncLocalStorage.ts";

const g = globalThis as { AsyncLocalStorage?: unknown };
const original = g.AsyncLocalStorage;
const provided = function ProvidedAsyncLocalStorage() {};

afterEach(() => {
  g.AsyncLocalStorage = original;
});

describe("installAsyncLocalStorage", () => {
  test("puts AsyncLocalStorage of Node.js on globalThis when it is missing", () => {
    delete g.AsyncLocalStorage;
    installAsyncLocalStorage();
    expect(g.AsyncLocalStorage).toBe(AsyncLocalStorage);
  });

  test("keeps an AsyncLocalStorage the environment already provides", () => {
    g.AsyncLocalStorage = provided;
    installAsyncLocalStorage();
    expect(g.AsyncLocalStorage).toBe(provided);
  });
});
