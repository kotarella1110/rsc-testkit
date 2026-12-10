import path from "node:path";
import type { RscAdapter } from "@rsc-testkit/react/adapter";

export function testAdapter(): RscAdapter {
  return {
    name: "test",
    server: { setup: path.join(import.meta.dirname, "serverSetup.ts") },
    client: { setup: path.join(import.meta.dirname, "clientSetup.tsx") },
  };
}
