import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { appRouterAliases, ESM_COPY_TO_CJS } from "./appRouterAliases.ts";

// Fails when an upgrade of Next.js changes the internals the adapter relies on
describe("Next.js internals", () => {
  test("the App Router replacements exist and each ESM copy on the rsc side has a CommonJS module at the same place for the test side", () => {
    for (const side of ["client", "server"] as const) {
      for (const file of Object.values(appRouterAliases(side))) {
        expect(fs.existsSync(file)).toBe(true);
        if (!ESM_COPY_TO_CJS.find.test(file)) continue;
        const cjs = file.replace(ESM_COPY_TO_CJS.find, ESM_COPY_TO_CJS.replacement);
        expect(fs.existsSync(cjs)).toBe(true);
      }
    }
  });
});
