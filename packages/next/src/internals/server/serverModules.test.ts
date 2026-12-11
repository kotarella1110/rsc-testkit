import { AsyncLocalStorage } from "node:async_hooks";
import { describe, expect, test } from "vitest";
import { getInternals } from "./serverModules.ts";

function kindOf(value: unknown) {
  if (value instanceof AsyncLocalStorage) return "AsyncLocalStorage";
  if (typeof value === "function")
    return /^class\b/.test(Function.prototype.toString.call(value)) ? "class" : "function";
  return typeof value;
}

// Fails when an upgrade of Next.js renames or removes an export the adapter loads, which would otherwise be undefined
describe("Next.js internals", () => {
  test("every loaded export of Next.js has the kind the adapter uses", () => {
    const internals = getInternals();
    expect(
      Object.fromEntries(Object.entries(internals).map(([name, value]) => [name, kindOf(value)])),
    ).toEqual({
      workAsyncStorage: "AsyncLocalStorage",
      workUnitAsyncStorage: "AsyncLocalStorage",
      actionAsyncStorage: "AsyncLocalStorage",
      createWorkStore: "function",
      createRequestStore: "function",
      RequestCookies: "class",
      ResponseCookies: "class",
      ActionDidNotRevalidate: "number",
      synchronizeMutableCookies: "function",
      executeRevalidates: "function",
      isRedirectError: "function",
      isHTTPAccessFallbackError: "function",
      getDraftModeProviderForCacheScope: "function",
    });
  });
});
