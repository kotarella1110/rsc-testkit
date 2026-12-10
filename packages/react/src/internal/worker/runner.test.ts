import { EvaluatedModules } from "vite/module-runner";
import { expect, it } from "vitest";
import type { Invalidations } from "../shared/protocol.ts";
import { dropInvalidated } from "./runner.ts";

function evaluated(...ids: string[]) {
  const modules = new EvaluatedModules();
  for (const id of ids) {
    const mod = modules.ensureModule(id, id);
    mod.meta = { id, url: id, file: id, code: "", invalidate: false };
    mod.evaluated = true;
  }
  return modules;
}

function answering(invalidations: Invalidations) {
  return async () => invalidations;
}

it("drops the local transform result and evaluation of invalidated modules", async () => {
  const modules = evaluated("/a.ts", "/b.ts");
  const version = await dropInvalidated(
    answering({ version: 3, all: false, ids: ["/b.ts"] }),
    modules,
    1,
  );
  expect(version).toBe(3);
  const [a, b] = ["/a.ts", "/b.ts"].map((id) => modules.getModuleById(id)!);
  expect([a.meta, a.evaluated]).toEqual([expect.anything(), true]);
  expect([b.meta, b.evaluated]).toEqual([undefined, false]);
});

it("drops every local transform result when everything is invalidated", async () => {
  const modules = evaluated("/a.ts", "/b.ts");
  await dropInvalidated(answering({ version: 2, all: true, ids: [] }), modules, 1);
  expect([...modules.idToModuleMap.values()].map((mod) => mod.meta)).toEqual([
    undefined,
    undefined,
  ]);
});

it("only records the version on the first request", async () => {
  const modules = evaluated("/a.ts");
  const version = await dropInvalidated(
    answering({ version: 5, all: true, ids: ["/a.ts"] }),
    modules,
    undefined,
  );
  expect(version).toBe(5);
  expect(modules.getModuleById("/a.ts")!.meta).toBeDefined();
});
