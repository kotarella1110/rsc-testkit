import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { FS_NAME } from "../../constants.ts";

const require = createRequire(import.meta.url);

export type PreviewProps = {
  previewModeId: string;
  previewModeSigningKey: string;
  previewModeEncryptionKey: string;
};

type IncrementalCache = {
  get(key: string, context: object): Promise<unknown>;
  set(key: string, data: unknown, context: object): Promise<void>;
  revalidateTag(tags: string | string[], durations?: object): Promise<void>;
};

// The memory layer of FileSystemCache, the default of next dev and next start
const MEMORY_CACHE_SIZE = 50 * 1024 * 1024;
// Even with flushToDisk: false, FETCH entries missing from memory are looked up on disk. Pointing at an empty location skips that
const NO_DIST_DIR = path.join(os.tmpdir(), `${FS_NAME}-${randomUUID()}`);

// Next.js creates an IncrementalCache per request and shares the contents through one module-level memory layer
export function createIncrementalCache(
  previewProps: PreviewProps,
  headers: Headers,
): IncrementalCache {
  const { IncrementalCache } = require("next/dist/server/lib/incremental-cache") as {
    IncrementalCache: new (options: object) => IncrementalCache;
  };
  const { nodeFs } = require("next/dist/server/lib/node-fs-methods") as {
    nodeFs: object;
  };
  const prerenderManifest = {
    version: 4,
    routes: {},
    dynamicRoutes: {},
    notFoundRoutes: [],
    preview: previewProps,
  };
  return new IncrementalCache({
    fs: nodeFs,
    dev: false,
    flushToDisk: false,
    minimalMode: false,
    serverDistDir: NO_DIST_DIR,
    requestHeaders: Object.fromEntries(headers),
    maxMemoryCacheSize: MEMORY_CACHE_SIZE,
    previewProps,
    prerenderManifest,
    // Next.js 16.3 reads the manifest through this getter. Each version ignores the option it does not know
    getPrerenderManifest: () => prerenderManifest,
    fetchCacheKeyPrefix: "",
    allowedRevalidateHeaderKeys: [],
  });
}

// The memory layer and the revalidateTag records are module singletons and Next.js has no way to clear them.
// Clear their contents so nothing carries over between test files (tests with serverIsolation: "test")
export function clearIncrementalCache() {
  const { getMemoryCache } =
    require("next/dist/server/lib/incremental-cache/memory-cache.external") as {
      getMemoryCache: (size: number) => {
        cache: Map<string, unknown>;
        remove(key: string): void;
      };
    };
  const memory = getMemoryCache(MEMORY_CACHE_SIZE);
  for (const key of memory.cache.keys()) memory.remove(key);
  const { tagsManifest } =
    require("next/dist/server/lib/incremental-cache/tags-manifest.external") as {
      tagsManifest: Map<string, unknown>;
    };
  tagsManifest.clear();
}
