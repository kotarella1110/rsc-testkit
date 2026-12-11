import { PACKAGE_NAME } from "../../constants.ts";
import { getInternals } from "./serverModules.ts";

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
