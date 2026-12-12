import { createRequire } from "node:module";
import { describe, expect, test } from "vitest";
import { nextIsAtLeast } from "../../__tests__/nextVersion.ts";
import { createRequestScope } from "./requestScope.ts";

const require = createRequire(import.meta.url);
const { cookies, headers } = require("next/headers") as typeof import("next/headers");
const { actionAsyncStorage } =
  require("next/dist/server/app-render/action-async-storage.external") as {
    actionAsyncStorage: { getStore(): unknown };
  };

function scope(phase: "render" | "action", cookie = "") {
  const setCookies: string[][] = [];
  const closers: (() => void)[] = [];
  const pending: Promise<unknown>[] = [];
  const created = createRequestScope({
    phase,
    url: { pathname: "/", search: "" },
    headers: new Headers(cookie ? { cookie, "user-agent": "vitest" } : {}),
    onUpdateCookies: (values) => setCookies.push(values),
    lifecycle: {
      waitUntil: (promise) => void pending.push(promise),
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
  async function close() {
    for (const closer of closers.splice(0)) closer();
    await Promise.all(pending);
  }
  return { ...created, setCookies, close };
}

function tagsManifest() {
  return (
    require("next/dist/server/lib/incremental-cache/tags-manifest.external") as {
      tagsManifest: Map<string, unknown>;
    }
  ).tagsManifest;
}

// Fails when an upgrade of Next.js changes the internals the adapter relies on
describe("Next.js internals", () => {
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

  test("passes revalidateTag to IncrementalCache before rendering after an Action", async () => {
    const request = scope("action");
    await request.run(async () => {
      const { updateTag } = require("next/cache") as typeof import("next/cache");
      updateTag("watched-after-action");
      await request.prepareRenderAfterAction({});
    });
    expect(tagsManifest().has("watched-after-action")).toBe(true);
  });

  test.runIf(nextIsAtLeast("16.5.0"))(
    "passes updateTag called after deciding not to render to IncrementalCache when the response closes",
    async () => {
      const request = scope("action");
      const { updateTag } = require("next/cache") as typeof import("next/cache");
      await request.run(async () => {
        expect(await request.prepareRenderAfterAction({})).toBe(false);
        updateTag("watched-on-close");
      });
      expect(tagsManifest().has("watched-on-close")).toBe(false);
      await request.close();
      expect(tagsManifest().has("watched-on-close")).toBe(true);
    },
  );
});
