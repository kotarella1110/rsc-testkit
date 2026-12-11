import { describe, expect, test } from "vitest";
import { clearIncrementalCache, createIncrementalCache } from "./incrementalCache.ts";

// Next.js keeps an entry when revalidateTag runs in the same millisecond the entry was written
function nextMillisecond() {
  return new Promise((resolve) => setTimeout(resolve, 2));
}

// Fails when an upgrade of Next.js changes the internals the adapter relies on
describe("Next.js internals", () => {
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
});
