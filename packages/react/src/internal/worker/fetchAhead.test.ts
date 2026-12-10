import type { FetchResult } from "vite/module-runner";
import { expect, it } from "vitest";
import { FetchAhead } from "./fetchAhead.ts";

function moduleResult(id: string, imports: string[]): FetchResult {
  return Object.assign({ code: "", id, file: id, url: id, invalidate: false }, { imports });
}

function setup(known: string[] = []) {
  const requests: [string, string | undefined][] = [];
  const resolvers = new Map<string, (result: FetchResult) => void>();
  const ahead = new FetchAhead(
    (url, importer) => {
      requests.push([url, importer]);
      return new Promise((resolve) => resolvers.set(url, resolve));
    },
    (url) => known.includes(url),
  );
  return { ahead, requests, resolvers };
}

it("fetches the imports of a response ahead and hands each to the runner once", async () => {
  const { ahead, requests, resolvers } = setup();
  ahead.follow(moduleResult("/app/page.ts", ["/app/a.ts", "react"]), 0);
  expect(requests).toEqual([
    ["/app/a.ts", "/app/page.ts"],
    ["react", "/app/page.ts"],
  ]);
  const a = moduleResult("/app/a.ts", []);
  resolvers.get("/app/a.ts")!(a);
  expect(await ahead.take("/app/a.ts", "/app/other.ts")).toBe(a);
  expect(ahead.take("/app/a.ts", "/app/page.ts")).toBeUndefined();
  // A bare specifier resolves per importer, so another importer must not get it
  expect(ahead.take("react", "/app/other.ts")).toBeUndefined();
  expect(ahead.take("react", "/app/page.ts")).toBeDefined();
});

it("keeps following the imports of prefetched results", async () => {
  const { ahead, requests, resolvers } = setup();
  ahead.follow(moduleResult("/app/page.ts", ["/app/a.ts"]), 0);
  resolvers.get("/app/a.ts")!(moduleResult("/app/a.ts", ["/app/b.ts"]));
  await Promise.resolve();
  expect(requests.map(([url]) => url)).toEqual(["/app/a.ts", "/app/b.ts"]);
});

it("skips URLs the runner already holds", () => {
  const { ahead, requests } = setup(["/app/a.ts"]);
  ahead.follow(moduleResult("/app/page.ts", ["/app/a.ts", "node:fs"]), 0);
  expect(requests).toEqual([]);
});

it("drops results requested before clear even when they arrive after it", async () => {
  const { ahead, resolvers } = setup();
  ahead.follow(moduleResult("/app/page.ts", ["/app/a.ts"]), 0);
  ahead.clear();
  resolvers.get("/app/a.ts")!(moduleResult("/app/a.ts", ["/app/b.ts"]));
  await Promise.resolve();
  expect(ahead.take("/app/a.ts", "/app/page.ts")).toBeUndefined();
  expect(ahead.take("/app/b.ts", "/app/a.ts")).toBeUndefined();
});
