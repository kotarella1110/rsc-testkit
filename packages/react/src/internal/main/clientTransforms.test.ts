import path from "node:path";
import type { Plugin } from "vite";
import { expect, it } from "vitest";
import { clientPlugins } from "./clientTransforms.ts";
import { SRC_DIR } from "../shared/constants.ts";

type Hook = (this: unknown, ...args: unknown[]) => unknown;

function plugin(name: string) {
  const found = clientPlugins(async (file) => `/@fs${file}`).find((p) => p.name.endsWith(name));
  if (!found) throw new Error(name);
  return found as Plugin & { transform: Hook; resolveId: Hook; load: Hook };
}

it("requests the rsc prefetch before the other imports of the test file", async () => {
  const code = [
    'import { render } from "./render";',
    'import { Page } from "./Page" with { env: "react-server" };',
    "render(Page);",
  ].join("\n");
  const result = (await plugin(":server-import").transform.call(
    {},
    code,
    "/app/page.test.tsx",
  )) as { code: string };
  const prefetch = /import "(virtual:rsc-testkit\/prefetch\?[^"]+)";/.exec(result.code)?.[1];
  expect(prefetch).toBeDefined();
  expect(result.code.indexOf(prefetch!)).toBeLessThan(result.code.indexOf('"./render"'));

  const loader = plugin(":prefetch");
  const id = loader.resolveId.call({}, prefetch) as string;
  expect(loader.load.call({}, id)).toContain(
    `__rscPrefetch(${JSON.stringify([["./Page", "/app/page.test.tsx"]])})`,
  );
});

it("imports added by the transform load internal files instead of the public entry", async () => {
  const code = 'import { Page } from "./Page" with { env: "react-server" };';
  const result = (await plugin(":server-import").transform.call(
    {},
    code,
    "/app/page.test.tsx",
  )) as { code: string };
  const injected = path.join(SRC_DIR, "internal/worker/injected.ts");
  expect(result.code).toContain(`import { __rscRef } from ${JSON.stringify(injected)};`);

  const loader = plugin(":prefetch");
  const prefetch = /import "(virtual:[^"]+)";/.exec(result.code)![1];
  expect(loader.load.call({}, loader.resolveId.call({}, prefetch))).toContain(
    `import { __rscPrefetch } from ${JSON.stringify(injected)};`,
  );
});

it("does not expose the functions called by transformed code from the public entry", async () => {
  const index = await import("../../index.tsx");
  expect(Object.keys(index)).not.toContain("__rscRef");
  expect(Object.keys(index)).not.toContain("__rscPrefetch");
});
