import fs from "node:fs";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { createRscServer } from "./rscServer.ts";
import { createApp } from "../../__tests__/helpers.ts";

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
});

function inlineMappings(code: string) {
  const base64 = /sourceMappingURL=data:application\/json[^,]*base64,(\S+)/.exec(code)?.[1];
  if (!base64) return undefined;
  return (
    JSON.parse(Buffer.from(base64, "base64").toString()) as {
      mappings: string;
    }
  ).mappings;
}

async function fetchFrom(source: string) {
  const app = createApp();
  cleanups.push(app.remove);
  fs.mkdirSync(app.file("node_modules/plain"), { recursive: true });
  fs.writeFileSync(
    app.file("node_modules/plain/index.js"),
    'export function plain() {\n  return "plain";\n}\n',
  );
  const server = await createRscServer(
    {
      root: app.root,
      mode: "test",
      cacheDir: path.join(app.root, ".vite"),
      envDir: app.root,
      envPrefix: undefined,
      alias: [],
      define: {},
      jsx: undefined,
    },
    {},
  );
  cleanups.push(() => server.close());
  const environment = server.environments.rsc;
  const page = path.join(app.root, "page.ts");
  const resolved = await environment.pluginContainer.resolveId(source, page);
  const result = await environment.fetchModule(
    resolved!.id.startsWith(`${app.root}/`)
      ? resolved!.id.slice(app.root.length)
      : `/@fs${resolved!.id}`,
  );
  return "code" in result ? result.code : "";
}

it("does not attach source maps to modules in node_modules", async () => {
  const code = await fetchFrom("./node_modules/plain/index.js");
  expect(code).toContain("plain");
  expect(inlineMappings(code) ?? "").toMatch(/^;*$/);
});

it("maps app files back to their original lines", async () => {
  const code = await fetchFrom("./page");
  expect(inlineMappings(code)).toMatch(/[A-Za-z]/);
});
