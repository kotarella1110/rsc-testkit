import { createRequire } from "node:module";
import { describe, expect, test } from "vitest";
import { nextIsAtLeast } from "./__tests__/nextVersion.ts";
import * as cacheExports from "./cache.ts";

const require = createRequire(import.meta.url);

// Fails when Next.js adds an export to next/cache, which cache.ts lists by hand
describe("next/cache wrapper", () => {
  test("wraps every export of next/cache", () => {
    // Added in Next.js 16.4. With 16.3 the wrapper exports them as undefined, as next/cache would
    const addedLater = nextIsAtLeast("16.4.0") ? [] : ["navigation", "prefetch"];
    expect(Object.keys(cacheExports).toSorted()).toEqual(
      [...Object.keys(require("next/cache")), ...addedLater].toSorted(),
    );
  });
});
