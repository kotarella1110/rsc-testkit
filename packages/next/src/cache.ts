import { createRequire } from "node:module";
import { currentRequest } from "./requests.ts";

// Wraps next/cache so tests can see the arguments of each call.
// next/cache is CommonJS without static export names, so the names are listed. src/cache.exports.test.ts fails when Next.js adds one
const nextCache = createRequire(import.meta.url)("next/cache") as typeof import("next/cache");

export const {
  unstable_cache,
  unstable_noStore,
  io,
  cacheLife,
  cacheTag,
  navigation,
  prefetch,
  unstable_cacheLife,
  unstable_cacheTag,
} = nextCache;

export const revalidatePath: typeof nextCache.revalidatePath = (path, type) => {
  nextCache.revalidatePath(path, type);
  currentRequest()?.revalidatedPaths.push(type ? { path, type } : { path });
};

export const revalidateTag: typeof nextCache.revalidateTag = (tag, profile) => {
  nextCache.revalidateTag(tag, profile);
  currentRequest()?.revalidatedTags.push(tag);
};

export const updateTag: typeof nextCache.updateTag = (tag) => {
  nextCache.updateTag(tag);
  currentRequest()?.revalidatedTags.push(tag);
};

export const refresh: typeof nextCache.refresh = () => {
  nextCache.refresh();
  const request = currentRequest();
  if (request) request.refreshed = true;
};
