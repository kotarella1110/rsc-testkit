import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { ParamValue as NextParamValue } from "next/dist/server/request/params";
import type { SearchParams as NextSearchParams } from "next/dist/server/request/search-params";
import { describe, expect, expectTypeOf, test } from "vitest";
import { matchRoute, staticPathname, type ParamValue, type SearchParams } from "./route.ts";
import * as cacheExports from "./cache.ts";
import { DEFINE_ENV_KEYS } from "./config.ts";
import {
  appRouterAliases,
  ESM_COPY_TO_CJS,
  clearIncrementalCache,
  createIncrementalCache,
  createRequestScope,
  loadNextConfig,
  nextDefineEnv,
  parseCookieHeader,
  parseSetCookies,
  serializeCookies,
} from "./internals.ts";

// Fails when an upgrade of Next.js changes the internals the adapter relies on
const require = createRequire(import.meta.url);
const { cookies, headers } = require("next/headers") as typeof import("next/headers");
const { actionAsyncStorage } =
  require("next/dist/server/app-render/action-async-storage.external") as {
    actionAsyncStorage: { getStore(): unknown };
  };

function scope(phase: "render" | "action", cookie = "") {
  const setCookies: string[][] = [];
  const closers: (() => void)[] = [];
  const created = createRequestScope({
    phase,
    url: { pathname: "/", search: "" },
    headers: new Headers(cookie ? { cookie, "user-agent": "vitest" } : {}),
    onUpdateCookies: (values) => setCookies.push(values),
    lifecycle: {
      waitUntil: () => {},
      onClose: (callback) => closers.push(callback),
      onAfterTaskError: () => {},
    },
    config: {
      cacheLifeProfiles: {},
      authInterrupts: false,
      previewProps: {
        previewModeId: "id",
        previewModeSigningKey: "signing",
        previewModeEncryptionKey: "encryption",
      },
    },
  });
  return { ...created, setCookies };
}

// Next.js keeps an entry when revalidateTag runs in the same millisecond the entry was written
function nextMillisecond() {
  return new Promise((resolve) => setTimeout(resolve, 2));
}

describe("Next.js internals", () => {
  test("the params and searchParams types match the ones Next.js passes to pages", () => {
    expectTypeOf<ParamValue>().toEqualTypeOf<NextParamValue>();
    expectTypeOf<SearchParams>().toEqualTypeOf<NextSearchParams>();
  });

  test("wraps every export of next/cache", () => {
    expect(Object.keys(cacheExports).toSorted()).toEqual(
      Object.keys(require("next/cache")).toSorted(),
    );
  });

  test("cookies() and headers() of next/headers read the created request store", async () => {
    const request = scope("render", "theme=dark");
    const [theme, userAgent] = await request.run(async () => [
      (await cookies()).get("theme")?.value,
      (await headers()).get("user-agent"),
    ]);
    expect([theme, userAgent]).toEqual(["dark", "vitest"]);
  });

  test("cookies().set in an Action store passes Set-Cookie to onUpdateCookies and marks a re-render", async () => {
    const request = scope("action");
    expect(request.revalidated()).toBe(false);
    await request.run(async () => (await cookies()).set("theme", "light"));
    expect(request.setCookies.at(-1)).toEqual(["theme=light; Path=/"]);
    expect(request.revalidated()).toBe(true);
  });

  test("renders after an Action in the render phase outside the Action, with deleted cookies shown as empty values", async () => {
    const request = scope("action", "theme=dark");
    const seen = await request.run(async () => {
      (await cookies()).delete("theme");
      const render = await request.prepareRenderAfterAction({});
      if (!render) throw new Error("expected a render after the Action");
      return render(async () => ({
        theme: (await cookies()).get("theme")?.value,
        inAction: actionAsyncStorage.getStore() !== undefined,
      }));
    });
    expect(seen).toEqual({ theme: "", inAction: false });
  });

  test("does not render after an Action without revalidation or cookie changes", async () => {
    const request = scope("action");
    expect(await request.run(() => request.prepareRenderAfterAction({}))).toBe(false);
  });

  test("cookies().set throws in a render store", async () => {
    const request = scope("render");
    await expect(request.run(async () => (await cookies()).set("theme", "light"))).rejects.toThrow(
      /Cookies can only be modified/,
    );
  });

  test("the imported process.env keys get the same value from the Next.js bundler on the test side and the rsc side", async () => {
    const dir = path.join(import.meta.dirname, "__tests__/app");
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

  test("keeps IncrementalCache in memory and drops entries on revalidateTag and clearIncrementalCache", async () => {
    const previewProps = {
      previewModeId: "id",
      previewModeSigningKey: "signing",
      previewModeEncryptionKey: "encryption",
    };
    const cache = () => createIncrementalCache(previewProps, new Headers());
    const entry = {
      kind: "FETCH",
      data: { headers: {}, body: '"value"', status: 200, url: "" },
      revalidate: false,
      tags: ["watched"],
    };
    const context = { kind: "FETCH", tags: ["watched"], revalidate: false };
    const read = async () =>
      (
        (await cache().get("watched-key", context)) as {
          value?: unknown;
        } | null
      )?.value;
    await cache().set("watched-key", entry, {
      fetchCache: true,
      tags: ["watched"],
      revalidate: false,
    });
    expect(await read()).toMatchObject({ kind: "FETCH", data: entry.data });
    await nextMillisecond();
    await cache().revalidateTag("watched");
    expect(await read()).toBeUndefined();
    await cache().set("watched-key", entry, {
      fetchCache: true,
      tags: ["watched"],
      revalidate: false,
    });
    clearIncrementalCache();
    expect(await read()).toBeUndefined();
  });

  test("passes revalidateTag to IncrementalCache before rendering after an Action", async () => {
    const request = scope("action");
    await request.run(async () => {
      const { updateTag } = require("next/cache") as typeof import("next/cache");
      updateTag("watched-after-action");
      await request.prepareRenderAfterAction({});
    });
    const { tagsManifest } =
      require("next/dist/server/lib/incremental-cache/tags-manifest.external") as {
        tagsManifest: Map<string, unknown>;
      };
    expect(tagsManifest.has("watched-after-action")).toBe(true);
  });

  test("the App Router replacements exist and each ESM copy on the rsc side has a CommonJS module at the same place for the test side", () => {
    for (const side of ["client", "server"] as const) {
      for (const file of Object.values(appRouterAliases(side))) {
        expect(fs.existsSync(file)).toBe(true);
        if (!ESM_COPY_TO_CJS.find.test(file)) continue;
        const cjs = file.replace(ESM_COPY_TO_CJS.find, ESM_COPY_TO_CJS.replacement);
        expect(fs.existsSync(cjs)).toBe(true);
      }
    }
  });

  test('the "use cache" store fields the adapter fills are the ones Next creates for a cache scope', () => {
    const wrapper = fs.readFileSync(
      createRequire(import.meta.url).resolve("next/dist/server/use-cache/use-cache-wrapper.js"),
      "utf8",
    );
    for (const field of [
      "type: 'cache'",
      "phase: 'render'",
      "implicitTags:",
      "explicitRevalidate: undefined",
      "explicitExpire: undefined",
      "explicitStale: undefined",
      "tags: null",
      "forceRevalidate:",
      "draftMode:",
      "rootParams:",
      "readRootParamNames:",
      "pendingNestedCacheMetadata:",
    ])
      expect(wrapper).toContain(field);
  });

  test("Next's route matching drops route groups and slots, decodes params and splits catch-alls", () => {
    expect(matchRoute("/(blog)/@modal/posts/[slug]", "/posts/a%20b")).toEqual({ slug: "a b" });
    expect(matchRoute("/docs/[...path]", "/docs/a/b")).toEqual({ path: ["a", "b"] });
    expect(matchRoute("/shop/[[...filters]]", "/shop")).toEqual({});
    expect(staticPathname("/(shop)/cart")).toBe("/cart");
  });

  test("serializes and parses cookies with Next's encoding", () => {
    const header = serializeCookies(new Map([["a b", "c d;e"]]));
    expect(parseCookieHeader(header)).toEqual([["a b", "c d;e"]]);
    expect(parseSetCookies(["x=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"])).toEqual([
      expect.objectContaining({ name: "x", value: "", expires: new Date(0) }),
    ]);
  });
});
