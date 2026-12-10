import { expect, test } from "vitest";
import "@rsc-testkit/react";
import { RSC_ENTRY } from "../shared/constants.ts";
import { idToUrl, state } from "./state.ts";

test("evaluates the rsc entry before the first test of a file that imports the package", () => {
  const entry = state.runner?.evaluatedModules.getModuleByUrl(idToUrl(RSC_ENTRY));
  expect(entry?.evaluated).toBe(true);
});
