import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Plugin } from "vite";
import { EvaluatedModules } from "vite/module-runner";
import { afterEach, describe, expect, it } from "vitest";
import { cacheKey } from "../main/cacheKey.ts";
import { createRscServer } from "../main/rscServer.ts";
import { TransformCache } from "../main/transformCache.ts";
import { idToUrl, unwrapId } from "./viteIds.ts";
import { isSoftInvalidated } from "./viteServer.ts";
import { createApp, serverBase } from "../../__tests__/helpers.ts";
import { versions } from "../../__tests__/versions.ts";

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
});

function app(files: Record<string, string> = {}) {
  const created = createApp();
  cleanups.push(created.remove);
  for (const [name, code] of Object.entries(files)) fs.writeFileSync(created.file(name), code);
  return created;
}

const virtualModule: Plugin = {
  name: "test:virtual",
  resolveId(source) {
    if (source === "virtual:upstream") return "\0virtual:upstream";
  },
  load(id) {
    if (id === "\0virtual:upstream") return 'export const virtual = "virtual";\n';
  },
};

async function server(root: string, plugins: Plugin[] = []) {
  const created = await createRscServer(serverBase(root), { server: { plugins: () => plugins } });
  cleanups.push(() => created.close());
  return created;
}

const v = versions.vite;

describe(`[vite ${v}] ids and URLs of the dev server → unstable/viteIds.ts`, () => {
  it("maps the ids of files in the root, outside the root and virtual modules to the URLs Vite uses", async () => {
    const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "rsc-testkit-outside-")));
    cleanups.push(() => fs.rmSync(outside, { recursive: true, force: true }));
    fs.writeFileSync(path.join(outside, "outside.ts"), 'export const outside = "outside";\n');
    const target = app({
      "entry.ts": [
        'import { a } from "./a";',
        `import { outside } from ${JSON.stringify(path.join(outside, "outside.ts"))};`,
        'import { virtual } from "virtual:upstream";',
        "export const value = [a, outside, virtual];",
        "",
      ].join("\n"),
    });
    const created = await server(target.root, [virtualModule]);
    const environment = created.environments.rsc;
    const result = await environment.transformRequest(
      idToUrl(target.file("entry.ts"), target.root),
    );
    const deps = result?.deps ?? [];
    expect(deps).toHaveLength(3);
    const pairs = await Promise.all(
      deps.map(async (url) => {
        const mod = await environment.moduleGraph.ensureEntryFromUrl(unwrapId(url));
        return { url, id: mod.id!, back: idToUrl(mod.id!, target.root) };
      }),
    );
    expect(pairs.map(({ url, back }) => back === url)).toEqual([true, true, true]);
    expect(pairs.map(({ id }) => id).toSorted()).toEqual(
      ["\0virtual:upstream", path.join(outside, "outside.ts"), target.file("a.ts")].toSorted(),
    );
  });
});

describe(`[vite ${v}] module graph invalidation state → unstable/viteServer.ts (isSoftInvalidated)`, () => {
  it("reports a soft invalidation and not a plain one", async () => {
    const target = app();
    const created = await server(target.root);
    const environment = created.environments.rsc;
    const graph = environment.moduleGraph;
    const url = idToUrl(target.file("a.ts"), target.root);

    await environment.transformRequest(url);
    const mod = (await graph.getModuleByUrl(url))!;
    graph.invalidateModule(mod, new Set(), Date.now(), false, true);
    expect(isSoftInvalidated(mod)).toBe(true);

    await environment.transformRequest(url);
    graph.invalidateModule(mod);
    expect(isSoftInvalidated(mod)).toBe(false);
  });
});

describe(`[vite ${v}] transform results set from outside → unstable/viteServer.ts (setTransformResult)`, () => {
  it("serves a result restored from disk through fetchModule without transforming again", async () => {
    const target = app();
    let transforms = 0;
    const counting: Plugin = {
      name: "test:count",
      transform(_, id) {
        if (id === target.file("a.ts")) transforms++;
      },
    };
    const url = idToUrl(target.file("a.ts"), target.root);
    async function open() {
      const created = await server(target.root, [counting]);
      const environment = created.environments.rsc;
      const cache = await TransformCache.open(environment, {
        directory: target.cacheDirectory,
        key: cacheKey({}, []),
      });
      cleanups.push(() => cache.close());
      return { environment, cache };
    }

    const first = await open();
    expect((await first.cache.prepare(url))?.outcome).toBe("transform");
    await first.cache.close();
    expect(transforms).toBe(1);

    const second = await open();
    expect((await second.cache.prepare(url))?.outcome).toBe("disk");
    const fetched = await second.environment.fetchModule(url);
    expect("code" in fetched && fetched.code).toContain('"a"');
    expect(transforms).toBe(1);
  });
});

describe(`[vite ${v}] evaluated module records of the runner → unstable/moduleRunner.ts (forgetModule, resetEvaluation)`, () => {
  const NODE_KEYS = [
    "evaluated",
    "exports",
    "file",
    "id",
    "importers",
    "imports",
    "map",
    "meta",
    "promise",
    "url",
  ];
  // The same from vite 8.0.0 through 8.4.2. A change means forgetModule() and resetEvaluation() need a review
  it("has the same fields that forgetModule and resetEvaluation reset", () => {
    const modules = new EvaluatedModules();
    // retainedSourceMaps appeared in a later vite 8 minor and only holds maps of removed modules
    expect(
      Object.keys(modules)
        .filter((key) => key !== "retainedSourceMaps")
        .toSorted(),
    ).toEqual(["fileToModulesMap", "idToModuleMap", "urlToIdModuleMap"]);
    expect(Object.keys(modules.ensureModule("/a.ts", "/a.ts")).toSorted()).toEqual(NODE_KEYS);
  });
});
