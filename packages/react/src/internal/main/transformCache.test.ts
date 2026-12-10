import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createApp,
  intersectionObserverAsSource,
  run,
  runVitest,
} from "../../__tests__/helpers.ts";

const apps: ReturnType<typeof createApp>[] = [];
function app() {
  const created = createApp();
  apps.push(created);
  return created;
}
afterEach(() => {
  for (const created of apps.splice(0)) created.remove();
});

function referenceKeys(codes: Map<string, string>) {
  return [...codes]
    .filter(([id]) => id.includes("/react-intersection-observer/"))
    .flatMap(([, code]) => [...code.matchAll(/registerClientReference\([^,]+,\s*("[^"]+")/g)])
    .map((match) => JSON.parse(match[1]) as string);
}

describe("saving transform results to disk", () => {
  it("transforms without saved results and restores them from disk on the next start", async () => {
    const target = app();
    expect((await run(target, "entry.ts")).relative()).toEqual({
      "entry.ts": "transform",
      "a.ts": "transform",
      "b.ts": "transform",
      "foo/index.ts": "transform",
    });
    expect((await run(target, "entry.ts")).relative()).toEqual({
      "entry.ts": "disk",
      "a.ts": "disk",
      "b.ts": "disk",
      "foo/index.ts": "disk",
    });
  });

  it("transforms only the changed file again", async () => {
    const target = app();
    await run(target, "entry.ts");
    fs.writeFileSync(target.file("b.ts"), 'export const b = "changed";\n');
    expect((await run(target, "entry.ts")).relative()).toEqual({
      "entry.ts": "disk",
      "a.ts": "disk",
      "b.ts": "transform",
      "foo/index.ts": "disk",
    });
  });

  it.each([
    ["define", { define: { __FLAG__: "true" } }],
    ["alias", { alias: [{ find: "~", replacement: "/x" }] }],
    ["adapters", { options: { adapters: [{ name: "other", server: { modules: {} } }] } }],
  ])("transforms everything again when %s changes", async (_, changed) => {
    const target = app();
    await run(target, "entry.ts");
    const outcomes = (await run(target, "entry.ts", changed)).relative();
    expect(Object.values(outcomes)).toEqual(Array(4).fill("transform"));
  });

  it("does not use saved results when a new file changes a resolution", async () => {
    const target = app();
    await run(target, "entry.ts");
    fs.writeFileSync(target.file("foo.ts"), 'export const foo = "foo.ts";\n');
    expect((await run(target, "entry.ts")).relative()).toEqual({
      "entry.ts": "transform",
      "a.ts": "disk",
      "b.ts": "disk",
      "foo.ts": "transform",
    });
  });

  it("discards truncated files and transforms again", async () => {
    const target = app();
    await run(target, "entry.ts");
    const files = fs.readdirSync(target.cacheDirectory).filter((file) => !file.startsWith("_"));
    for (const file of files) {
      const full = path.join(target.cacheDirectory, file);
      fs.writeFileSync(full, fs.readFileSync(full, "utf8").slice(0, 20));
    }
    expect(Object.values((await run(target, "entry.ts")).relative())).toEqual(
      Array(4).fill("transform"),
    );
    expect(Object.values((await run(target, "entry.ts")).relative())).toEqual(
      Array(4).fill("disk"),
    );
  });

  it('does not save "use server" files', async () => {
    const target = app();
    await run(target, "form.ts");
    expect((await run(target, "form.ts")).relative()).toEqual({
      "form.ts": "disk",
      "action.ts": "unsaved",
    });
  });

  describe('a package with a "use client" entry imported by a bare specifier', () => {
    const expected = [
      "/@id/__x00__virtual:vite-rsc/client-package-proxy/react-intersection-observer",
    ];
    const options = { options: intersectionObserverAsSource };

    it("keeps the same reference keys with a warm cache", async () => {
      const target = app();
      const cold = await run(target, "page.ts", options);
      expect(new Set(referenceKeys(cold.codes))).toEqual(new Set(expected));
      const warm = await run(target, "page.ts", options);
      expect(warm.relative()).toEqual({ "page.ts": "disk" });
      expect(new Set(referenceKeys(warm.codes))).toEqual(new Set(expected));
    });

    it("keeps the same reference keys when only the importer's entry is deleted", async () => {
      const target = app();
      await run(target, "page.ts", options);
      for (const file of fs.readdirSync(target.cacheDirectory)) {
        if (file.startsWith("_")) continue;
        const full = path.join(target.cacheDirectory, file);
        const entry = JSON.parse(fs.readFileSync(full, "utf8")) as {
          id: string;
        };
        if (entry.id === target.file("page.ts")) fs.rmSync(full);
      }
      const warm = await run(target, "page.ts", options);
      expect(warm.relative()).toEqual({ "page.ts": "transform" });
      expect(new Set(referenceKeys(warm.codes))).toEqual(new Set(expected));
    });
  });
});

describe("running in Vitest", () => {
  it("calls a Server Action with a warm cache", async () => {
    const target = app();
    const cold = await runVitest(target.cacheDirectory);
    expect(cold.code).toBe(0);
    expect(cold.saved.size).toBeGreaterThan(0);
    const warm = await runVitest(target.cacheDirectory);
    expect(warm.code).toBe(0);
    expect(warm.saved).toEqual(cold.saved);
  });

  it("runs two Vitest processes at once without failures", async () => {
    const target = app();
    const runs = await Promise.all([
      runVitest(target.cacheDirectory),
      runVitest(target.cacheDirectory),
    ]);
    expect(runs.map((result) => result.code)).toEqual([0, 0]);
    const saved = (await runVitest(target.cacheDirectory)).saved;
    const warm = await runVitest(target.cacheDirectory);
    expect(warm.code).toBe(0);
    expect(saved.size).toBeGreaterThan(0);
    expect(warm.saved).toEqual(saved);
  });
});
