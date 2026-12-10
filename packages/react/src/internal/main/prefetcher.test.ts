import fs from "node:fs";
import { afterEach, expect, it } from "vitest";
import { createApp, startModules } from "../../__tests__/helpers.ts";

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
});

async function setup(warmupFiles: string[] = []) {
  const app = createApp();
  cleanups.push(app.remove);
  const started = await startModules(app, warmupFiles.map(app.file));
  cleanups.push(started.close);
  return { app, ...started };
}

it("does not transform without a request", async () => {
  const { modules, url, isTransformed } = await setup(["entry.ts"]);
  modules.getBuiltins();
  expect(await isTransformed(url("a.ts"))).toBe(false);
});

it("transforms setup files and their imports on warmup before any request", async () => {
  const { modules, url, isTransformed } = await setup(["entry.ts"]);
  modules.warmup();
  await modules.idle();
  expect(await isTransformed(url("a.ts"))).toBe(true);
  expect(await isTransformed(url("foo/index.ts"))).toBe(true);
});

it("transforms the imports of components a test file loads before any request", async () => {
  const { app, modules, url, isTransformed } = await setup();
  modules.prefetch("./entry", app.file("page.test.tsx"));
  await modules.idle();
  expect(await isTransformed(url("b.ts"))).toBe(true);
});

it("keeps the runner from using its stale copy after a prefetch re-transforms a changed file", async () => {
  const { app, modules, url } = await setup(["entry.ts"]);
  await modules.fetchModule(url("b.ts"), null, {});
  fs.writeFileSync(app.file("b.ts"), 'export const b = "changed";\n');
  modules.invalidateFile(app.file("b.ts"));
  modules.warmup();
  await modules.idle();
  const result = await modules.fetchModule(url("b.ts"), null, {
    cached: true,
  });
  expect("code" in result && result.code).toContain('"changed"');
});
