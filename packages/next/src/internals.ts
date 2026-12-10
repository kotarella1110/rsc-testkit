import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";
import { FS_NAME, PACKAGE_NAME } from "./constants.ts";

// Everything that relies on unexported internals of Next.js (request stores, the cookie implementation, Action detection) lives here.
// test/internals.test.ts fails when an upgrade of Next.js changes them

export type { ResponseCookie };

// On the rsc side, next is a separate copy transformed by Vite. Next.js keeps the request stores (AsyncLocalStorage) on globalThis,
// so they are shared with this copy loaded through Node's require
const require = createRequire(import.meta.url);

type Internals = {
  workAsyncStorage: AsyncLocalStorage<object>;
  workUnitAsyncStorage: AsyncLocalStorage<object>;
  actionAsyncStorage: AsyncLocalStorage<object>;
  createWorkStore: (context: object) => WorkStore;
  createRequestStore: (inputs: object) => RequestStore;
  RequestCookies: new (headers: Headers) => {
    set(name: string, value: string): void;
    getAll(): { name: string; value: string }[];
  };
  ResponseCookies: new (headers: Headers) => { getAll(): ResponseCookie[] };
  ActionDidNotRevalidate: number;
  synchronizeMutableCookies: (requestStore: RequestStore) => void;
  executeRevalidates: (workStore: WorkStore) => Promise<void> | false;
  isRedirectError: (error: unknown) => boolean;
  isHTTPAccessFallbackError: (error: unknown) => boolean;
  getDraftModeProviderForCacheScope: (workStore: object, workUnitStore: object) => unknown;
};

type WorkStore = { pathWasRevalidated?: number; isDraftMode?: boolean };
type RequestStore = {
  phase: "render" | "action";
  draftMode: { isEnabled: boolean };
};

// Next.js creates its AsyncLocalStorage from globalThis.AsyncLocalStorage when the module is first evaluated and keeps one per version on globalThis.
// Evaluated without it, a no-op stand-in is used for good
export function installAsyncLocalStorage() {
  // oxlint-disable-next-line import/no-unassigned-import -- Loaded for its side effect of installing AsyncLocalStorage before Next.js reads it
  require("next/dist/server/node-environment-baseline");
}

// Next.js 16.4 keeps each AsyncLocalStorage on globalThis, keyed by its version, so the rsc-side copy of next and the
// one loaded here share them. Next.js 16.3 creates them in modules of their own, so on the rsc side those modules are
// replaced with the instances loaded here
const ASYNC_STORAGE_INSTANCE =
  /next\/dist\/(?:esm\/)?(server\/app-render\/([\w-]+-async-storage)-instance)\.js$/;

let sharedThroughGlobal: boolean | undefined;

function sharesAsyncStorageThroughGlobal() {
  return (sharedThroughGlobal ??=
    "getOrCreateGlobalAsyncLocalStorage" in
    require("next/dist/server/app-render/async-local-storage"));
}

// The export of each instance module is named after its file: work-unit-async-storage-instance.js exports workUnitAsyncStorageInstance
export function asyncStorageInstanceExport(file: string) {
  const match = ASYNC_STORAGE_INSTANCE.exec(file);
  if (!match) return undefined;
  const name = `${match[2]}-instance`.replace(/-(\w)/g, (_, letter: string) =>
    letter.toUpperCase(),
  );
  return { file: require.resolve(`next/dist/${match[1]}`), name };
}

// The module that stands in for an instance module on the rsc side, or undefined when the rsc side can load its own
export function sharedAsyncStorageInstanceModule(id: string) {
  if (sharesAsyncStorageThroughGlobal()) return undefined;
  const instance = asyncStorageInstanceExport(id.split("?")[0]);
  if (!instance) return undefined;
  return [
    'import { createRequire } from "node:module";',
    `export const ${instance.name} = createRequire(import.meta.url)(${JSON.stringify(instance.file)}).${instance.name};`,
    "",
  ].join("\n");
}

type RouteMatcher = (pathname: string) => Record<string, string | string[] | undefined> | false;

type RouteUtils = {
  normalizeAppPath: (route: string) => string;
  getRouteRegex: (route: string) => object;
  getRouteMatcher: (regex: object) => RouteMatcher;
};

let routeUtils: RouteUtils | undefined;

// Next's own route matching, so params are decoded and catch-alls split as in Next.js
export function nextRouteUtils(): RouteUtils {
  if (routeUtils) return routeUtils;
  routeUtils = {
    normalizeAppPath: require("next/dist/shared/lib/router/utils/app-paths").normalizeAppPath,
    getRouteRegex: require("next/dist/shared/lib/router/utils/route-regex").getRouteRegex,
    getRouteMatcher: require("next/dist/shared/lib/router/utils/route-matcher").getRouteMatcher,
  };
  return routeUtils;
}

let internals: Internals | undefined;

function load(): Internals {
  installAsyncLocalStorage();
  const cookies = require("next/dist/compiled/@edge-runtime/cookies");
  const loaded: Internals = {
    workAsyncStorage: require("next/dist/server/app-render/work-async-storage.external")
      .workAsyncStorage,
    workUnitAsyncStorage: require("next/dist/server/app-render/work-unit-async-storage.external")
      .workUnitAsyncStorage,
    actionAsyncStorage: require("next/dist/server/app-render/action-async-storage.external")
      .actionAsyncStorage,
    createWorkStore: require("next/dist/server/async-storage/work-store").createWorkStore,
    createRequestStore: require("next/dist/server/async-storage/request-store").createRequestStore,
    RequestCookies: cookies.RequestCookies,
    ResponseCookies: cookies.ResponseCookies,
    ActionDidNotRevalidate: require("next/dist/shared/lib/action-revalidation-kind")
      .ActionDidNotRevalidate,
    synchronizeMutableCookies: require("next/dist/server/async-storage/request-store")
      .synchronizeMutableCookies,
    executeRevalidates: require("next/dist/server/revalidation-utils").executeRevalidates,
    isRedirectError: require("next/dist/client/components/redirect-error").isRedirectError,
    isHTTPAccessFallbackError:
      require("next/dist/client/components/http-access-fallback/http-access-fallback")
        .isHTTPAccessFallbackError,
    getDraftModeProviderForCacheScope:
      require("next/dist/server/app-render/work-unit-async-storage.external")
        .getDraftModeProviderForCacheScope,
  };
  for (const name of ["workAsyncStorage", "workUnitAsyncStorage", "actionAsyncStorage"] as const) {
    if (!(loaded[name] instanceof AsyncLocalStorage)) {
      throw new Error(
        `[${PACKAGE_NAME}] Next's ${name} is not an AsyncLocalStorage because a Next module was loaded before the ${PACKAGE_NAME} clientSetup. Pass nextAdapter() to the adapters of rscTestkit() and do not load Next modules before the test setup files.`,
      );
    }
  }
  return loaded;
}

function getInternals() {
  return (internals ??= load());
}

// In App Router code the Next.js bundler replaces entries such as next/link with App Router modules (createAppRouterApiAliases in
// create-compiler-aliases). Without that, the test side loads Pages Router components and the rsc side loads components with hooks.
// "use client" components on the rsc side use the ESM copies: plugin-rsc cannot read CommonJS exports and would create references without exports
export function appRouterAliases(side: "client" | "server"): Record<string, string> {
  if (side === "client")
    return {
      "next/link": require.resolve("next/dist/client/app-dir/link"),
      "next/form": require.resolve("next/dist/client/app-dir/form"),
      "next/dynamic": require.resolve("next/dist/shared/lib/app-dynamic"),
    };
  return {
    "next/link": require.resolve("next/dist/esm/client/app-dir/link.react-server.js"),
    "next/form": require.resolve("next/dist/esm/client/app-dir/form.js"),
    "next/script": require.resolve("next/dist/esm/client/script.js"),
    "next/image": require.resolve("next/dist/esm/shared/lib/image-external.js"),
    "next/dynamic": require.resolve("next/dist/shared/lib/app-dynamic"),
    "next/navigation": require.resolve("next/dist/client/components/navigation.react-server"),
    "next/error": require.resolve("next/dist/api/error.react-server"),
  };
}

// References created on the rsc side from the ESM copies are loaded from the CommonJS next/dist on the test side.
// The ESM copies create their own Contexts, which would not match the ones next/navigation reads
export const ESM_COPY_TO_CJS = {
  find: /^(.*\/)?next\/dist\/esm\/(.*)$/,
  replacement: "$1next/dist/$2",
};

type LoadedNextConfig = {
  env?: Record<string, string>;
  cacheComponents?: boolean;
  cacheLife?: Record<string, unknown>;
  experimental?: { authInterrupts?: boolean };
  distDir: string;
};

// Read next.config in the test phase (PHASE_TEST), as next/jest does
export async function loadNextConfig(dir: string): Promise<LoadedNextConfig> {
  const loadConfig = require("next/dist/server/config").default as (
    phase: string,
    dir: string,
  ) => Promise<LoadedNextConfig>;
  const { PHASE_TEST } = require("next/dist/shared/lib/constants") as {
    PHASE_TEST: string;
  };
  return loadConfig(PHASE_TEST, dir);
}

function defineEnvFor(config: LoadedNextConfig, dir: string, side: "client" | "server") {
  const { getDefineEnv } = require("next/dist/build/define-env") as {
    getDefineEnv: (options: object) => Record<string, string | undefined>;
  };
  return getDefineEnv({
    isTurbopack: true,
    config,
    dev: true,
    distDir: config.distDir,
    projectPath: dir,
    isClient: side === "client",
    isNodeServer: side === "server",
    isEdgeServer: false,
    hasRewrites: false,
    omitNonDeterministic: false,
  });
}

// Values the Next.js bundler puts into process.env.<key>. Keys whose value differs between the test side (client) and the rsc side (server) become undefined
export function nextDefineEnv(config: LoadedNextConfig, dir: string): Record<string, unknown> {
  const client = defineEnvFor(config, dir, "client");
  const server = defineEnvFor(config, dir, "server");
  const env: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(client)) {
    if (!key.startsWith("process.env.") || value !== server[key]) continue;
    env[key.slice("process.env.".length)] = value === undefined ? undefined : JSON.parse(value);
  }
  return env;
}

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

export function serializeCookies(cookies: Map<string, string>) {
  const { RequestCookies } = getInternals();
  const headers = new Headers();
  const requestCookies = new RequestCookies(headers);
  for (const [name, value] of cookies) requestCookies.set(name, value);
  return headers.get("cookie") ?? "";
}

export function parseCookieHeader(header: string) {
  const { RequestCookies } = getInternals();
  return new RequestCookies(new Headers({ cookie: header }))
    .getAll()
    .map(({ name, value }) => [name, value] as const);
}

export function parseSetCookies(setCookies: string[]): ResponseCookie[] {
  const { ResponseCookies } = getInternals();
  const headers = new Headers();
  for (const setCookie of setCookies) headers.append("set-cookie", setCookie);
  // Next's parser turns an empty Set-Cookie value (emitted by cookies().delete) into a cookie without a value
  return new ResponseCookies(headers)
    .getAll()
    .map((cookie) => ({ ...cookie, value: cookie.value ?? "" }));
}

export type RequestLifecycle = {
  waitUntil: (promise: Promise<unknown>) => void;
  onClose: (callback: () => void) => void;
  onAfterTaskError: (error: unknown) => void;
};

export type NextRequestScope = {
  run<T>(callback: () => T): T;
  // Whether revalidatePath, revalidateTag, refresh or a cookie change happened
  revalidated(): boolean;
  // Wraps the render when the page is rendered in the same response after the Action
  prepareRenderAfterAction(result: {
    error?: unknown;
  }): Promise<(<T>(render: () => T) => T) | false>;
};

export type RequestConfig = {
  cacheLifeProfiles: Record<string, unknown>;
  authInterrupts: boolean;
  previewProps: PreviewProps;
};

export type PreviewProps = {
  previewModeId: string;
  previewModeSigningKey: string;
  previewModeEncryptionKey: string;
};

export function createRequestScope({
  phase,
  url,
  headers,
  onUpdateCookies,
  lifecycle,
  config,
}: {
  phase: "render" | "action";
  url: { pathname: string; search: string };
  headers: Headers;
  onUpdateCookies: (setCookies: string[]) => void;
  lifecycle: RequestLifecycle;
  config: RequestConfig;
}): NextRequestScope {
  const next = getInternals();
  const workStore = next.createWorkStore({
    page: "/page",
    renderOpts: {
      cacheLifeProfiles: config.cacheLifeProfiles,
      staticPageGenerationTimeout: 60,
      incrementalCache: createIncrementalCache(config.previewProps, headers),
      cacheComponents: false,
      validationLevel: "warning",
      experimental: {
        isRoutePPREnabled: false,
        authInterrupts: config.authInterrupts,
        useCacheTimeout: 0,
        durableUseCacheEntries: false,
      },
      waitUntil: lifecycle.waitUntil,
      onClose: lifecycle.onClose,
      onAfterTaskError: lifecycle.onAfterTaskError,
    },
    buildId: FS_NAME,
    deploymentId: "",
    previouslyRevalidatedTags: [],
  });
  const requestStore = next.createRequestStore({
    phase,
    headers,
    onUpdateCookies,
    url,
    rootParams: {},
    implicitTags: { tags: [], expirationsByCacheKind: new Map() },
    resumeDataCache: null,
    previewProps: config.previewProps,
    isHmrRefresh: false,
    serverComponentsHmrCache: undefined,
    hmrRefreshHash: undefined,
    stagedFallbackParams: null,
  });
  workStore.isDraftMode = requestStore.draftMode.isEnabled;
  function revalidated() {
    const kind = workStore.pathWasRevalidated;
    return kind !== undefined && kind !== next.ActionDidNotRevalidate;
  }
  return {
    run(callback) {
      const inRequest = () =>
        next.workAsyncStorage.run(workStore, () =>
          next.workUnitAsyncStorage.run(requestStore, callback),
        );
      // redirect() chooses push or replace depending on whether it runs inside an Action
      return phase === "action"
        ? next.actionAsyncStorage.run({ isAction: true }, inRequest)
        : inRequest();
    },
    revalidated,
    // Finish revalidation after moving to the render phase, in the same order as Next's action handler
    async prepareRenderAfterAction(result) {
      const threw = "error" in result;
      if (!threw && !revalidated()) {
        const pending = next.executeRevalidates(workStore);
        if (pending) lifecycle.waitUntil(pending);
        return false;
      }
      requestStore.phase = "render";
      // Let cookies() in the render see the cookies set or deleted by the Action
      next.synchronizeMutableCookies(requestStore);
      workStore.isDraftMode = requestStore.draftMode.isEnabled;
      await next.executeRevalidates(workStore);
      if (threw) {
        // redirect() does not render the current page. notFound() and similar errors do, and other errors only after a revalidation
        if (next.isRedirectError(result.error)) return false;
        if (!next.isHTTPAccessFallbackError(result.error) && !revalidated()) return false;
      }
      // redirect() during the render is not inside the Action (it replaces)
      return (render) => next.actionAsyncStorage.exit(render);
    },
  };
}

export type NextCacheLife = {
  stale: number | undefined;
  revalidate: number;
  expire: number;
  // false when cacheLife() was not called. The values are then the "default" profile of next.config, lowered by the
  // nested "use cache" calls with shorter lifetimes
  explicit: boolean;
};

export type CacheEntry = {
  // cacheTag() of this call and the tags of the "use cache" calls nested in it
  tags: string[];
  cacheLife: NextCacheLife;
};

type CacheLifeProfile = { stale?: number; revalidate: number; expire: number };

type CacheStore = {
  type: string;
  tags: string[] | null;
  stale: number | undefined;
  revalidate: number;
  expire: number;
  explicitStale?: number;
  explicitRevalidate?: number;
  explicitExpire?: number;
};

function isCacheStore(store: { type: string }): store is CacheStore {
  return store.type === "cache" || store.type === "private-cache";
}

// Next.js stores the tags of a nested entry in the outer entry too, and lowers the lifetime of an outer entry
// without cacheLife() to the shortest one inside it
function propagateToOuter(outer: CacheStore, entry: CacheEntry) {
  const tags = (outer.tags ??= []);
  for (const tag of entry.tags) if (!tags.includes(tag)) tags.push(tag);
  const { stale, revalidate, expire } = entry.cacheLife;
  if (outer.stale !== undefined && stale !== undefined && outer.stale > stale) outer.stale = stale;
  if (outer.revalidate > revalidate) outer.revalidate = revalidate;
  if (outer.expire > expire) outer.expire = expire;
}

// Runs a "use cache" function the way Next.js does in Draft Mode: every call executes and nothing is saved. The work
// unit store of type "cache" makes Next's own cookies(), headers(), draftMode(), cacheLife() and cacheTag() behave as
// inside a cache scope. Only the fields those functions read are filled; the rest of Next's cache store serves the
// cache handlers, which are not used
export async function runInUseCacheScope<T>(
  kind: string,
  run: () => Promise<T>,
): Promise<{ result: T; entry: CacheEntry }> {
  const next = getInternals();
  const workStore = next.workAsyncStorage.getStore();
  const outer = next.workUnitAsyncStorage.getStore() as
    | {
        type: string;
        implicitTags?: unknown;
        rootParams?: unknown;
        cookies?: unknown;
        headers?: unknown;
      }
    | undefined;
  if (!workStore || !outer)
    throw new Error(
      `[${PACKAGE_NAME}] A "use cache" function was called outside of a render or a Server Action. Call it from the components or actions renderServer() runs.`,
    );
  const { cacheLifeProfiles } = workStore as {
    cacheLifeProfiles?: Record<string, CacheLifeProfile | undefined>;
  };
  const defaultLife = cacheLifeProfiles?.default;
  if (!defaultLife)
    throw new Error(`[${PACKAGE_NAME}] next.config has no "default" cacheLife profile.`);
  // "use cache: private" may read cookies() and headers() of the request
  const privateFields =
    kind === "private" ? { cookies: outer.cookies, headers: outer.headers } : {};
  const store: CacheStore & Record<string, unknown> = {
    ...privateFields,
    type: kind === "private" ? "private-cache" : "cache",
    phase: "render",
    implicitTags: outer.implicitTags,
    rootParams: outer.rootParams,
    tags: null,
    stale: defaultLife.stale,
    revalidate: defaultLife.revalidate,
    expire: defaultLife.expire,
    explicitRevalidate: undefined,
    explicitExpire: undefined,
    explicitStale: undefined,
    forceRevalidate: true,
    draftMode: next.getDraftModeProviderForCacheScope(workStore, outer),
    readRootParamNames: new Set(),
    pendingNestedCacheMetadata: new Set(),
  };
  const result = await next.workUnitAsyncStorage.run(store, run);
  const entry: CacheEntry = {
    tags: store.tags ?? [],
    cacheLife: {
      stale: store.explicitStale ?? store.stale,
      revalidate: store.explicitRevalidate ?? store.revalidate,
      expire: store.explicitExpire ?? store.expire,
      explicit:
        store.explicitStale !== undefined ||
        store.explicitRevalidate !== undefined ||
        store.explicitExpire !== undefined,
    },
  };
  if (isCacheStore(outer)) propagateToOuter(outer, entry);
  return { result, entry };
}
