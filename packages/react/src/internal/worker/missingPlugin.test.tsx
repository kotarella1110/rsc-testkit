import { afterEach, expect, test } from "vitest";
import { renderServer } from "@rsc-testkit/react";
import { PROVIDE_KEY } from "../shared/constants.ts";

// Removing only the provided value avoids a separate config without the plugin
const provided = (
  globalThis as unknown as {
    __vitest_worker__: { providedContext: Record<string, unknown> };
  }
)
  // oxlint-disable-next-line no-underscore-dangle -- Vitest keeps its worker state under this global
  .__vitest_worker__.providedContext;
const saved = provided[PROVIDE_KEY];
afterEach(() => {
  provided[PROVIDE_KEY] = saved;
});

test("reports the missing plugin instead of blaming the import syntax", async () => {
  delete provided[PROVIDE_KEY];
  await expect(renderServer(<div />)).rejects.toThrow(
    "rscTestkit() is not in the plugins of the Vitest config",
  );
});
