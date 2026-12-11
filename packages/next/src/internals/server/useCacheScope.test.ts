import fs from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, test } from "vitest";
import { nextIsAtLeast } from "../../__tests__/nextVersion.ts";

// Fails when an upgrade of Next.js changes the internals the adapter relies on
describe("Next.js internals", () => {
  test('the "use cache" store fields the adapter fills are the ones Next creates for a cache scope', () => {
    const wrapper = fs.readFileSync(
      createRequire(import.meta.url).resolve("next/dist/server/use-cache/use-cache-wrapper.js"),
      "utf8",
    );
    for (const field of [
      "type: 'cache'",
      "phase: 'render'",
      "implicitTags:",
      "explicitRevalidate: undefined",
      "explicitExpire: undefined",
      "explicitStale: undefined",
      "tags: null",
      "forceRevalidate:",
      "draftMode:",
      "rootParams:",
      "readRootParamNames:",
      // Added in Next.js 16.4.5. Earlier versions ignore the field
      ...(nextIsAtLeast("16.4.5") ? ["pendingNestedCacheMetadata:"] : []),
    ])
      expect(wrapper).toContain(field);
  });
});
