import path from "node:path";
import { describe, expect, test } from "vitest";
import { DEFINE_ENV_KEYS } from "../../config.ts";
import { loadNextConfig, nextDefineEnv } from "./loadConfig.ts";

// Fails when an upgrade of Next.js changes the internals the adapter relies on
describe("Next.js internals", () => {
  test("the imported process.env keys get the same value from the Next.js bundler on the test side and the rsc side", async () => {
    const dir = path.join(import.meta.dirname, "../../__tests__/app");
    const env = nextDefineEnv(await loadNextConfig(dir), dir);
    for (const key of DEFINE_ENV_KEYS) expect(env).toHaveProperty([key]);
    expect(env).toMatchObject({
      __NEXT_EXPERIMENTAL_AUTH_INTERRUPTS: true,
      CONFIG_GREETING: "from next.config",
      __NEXT_IMAGE_OPTS: expect.objectContaining({
        deviceSizes: expect.any(Array),
      }),
    });
    expect(env).not.toHaveProperty(["NEXT_RUNTIME"]);
  });
});
