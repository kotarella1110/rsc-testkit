import fs from "node:fs";
import { afterEach, expect, it } from "vitest";
import { createApp, startModules } from "../../__tests__/helpers.ts";

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
});

async function setup() {
  const app = createApp();
  cleanups.push(app.remove);
  const started = await startModules(app);
  cleanups.push(started.close);
  return { app, ...started };
}

it("returns a fresh transform for a changed file even when the runner holds the old one", async () => {
  const { app, modules, url } = await setup();
  const first = await modules.fetchModule(url("b.ts"), null, {});
  expect("code" in first && first.code).toContain('"b"');
  fs.writeFileSync(app.file("b.ts"), 'export const b = "changed";\n');
  modules.invalidateFile(app.file("b.ts"));
  const second = await modules.fetchModule(url("b.ts"), null, {
    cached: true,
  });
  expect("code" in second && second.code).toContain('"changed"');
});

it("returns only the modules invalidated after the given version", async () => {
  const { app, modules, url } = await setup();
  const initial = modules.getInvalidations(0);
  expect(initial).toEqual({ version: 0, all: false, ids: [] });
  await modules.fetchModule(url("b.ts"), null, {});
  modules.invalidateFile(app.file("b.ts"));
  const changed = modules.getInvalidations(initial.version);
  expect(changed.all).toBe(false);
  expect(changed.ids).toEqual([app.file("b.ts")]);
  expect(modules.getInvalidations(changed.version).ids).toEqual([]);
});

it("returns all when everything is invalidated, as on re-pre-bundling", async () => {
  const { modules, url } = await setup();
  await modules.fetchModule(url("b.ts"), null, {});
  modules.environment.moduleGraph.invalidateAll();
  expect(modules.getInvalidations(0).all).toBe(true);
});
