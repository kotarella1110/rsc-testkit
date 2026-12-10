import type { FetchFunctionOptions, FetchResult } from "vite/module-runner";
import type { RelayFetchResult } from "../shared/protocol.ts";

type Fetch = (
  url: string,
  importer: string | undefined,
  options: FetchFunctionOptions,
) => Promise<FetchResult>;

export function isBareSpecifier(url: string) {
  return !/^[./\0]/.test(url) && !/^(file|data|node):/.test(url);
}

// A bare specifier resolves differently per importer, so the importer is part of the key
export function requestKey(url: string, importer: string | undefined) {
  return isBareSpecifier(url) ? `${importer}\0${url}` : url;
}

// The runner asks for imports one at a time after evaluating the previous one, which serializes the round trips.
// Fetching the imports listed in each response ahead of time lets the runner get them locally
export class FetchAhead {
  private pending = new Map<string, Promise<FetchResult>>();

  constructor(
    private readonly fetch: Fetch,
    // URLs the runner already holds are requested with cached: true and never use the prefetched result
    private readonly isKnown: (url: string) => boolean,
    private readonly normalize: (url: string) => string = (url) => url,
  ) {}

  // Returned only once: the runner never requests the same URL twice with cached: false
  take(url: string, importer: string | undefined) {
    const key = requestKey(url, importer);
    const found = this.pending.get(key);
    if (found) this.pending.delete(key);
    return found;
  }

  // Earlier results may predate an invalidation. In-flight fetches land in the old Map and are dropped with it
  clear() {
    this.pending = new Map();
  }

  follow(result: FetchResult, startOffset: number | undefined) {
    this.followInto(this.pending, result, startOffset);
  }

  private followInto(
    pending: Map<string, Promise<FetchResult>>,
    result: FetchResult,
    startOffset: number | undefined,
  ) {
    const fetched = result as RelayFetchResult;
    if (!("code" in fetched) || !fetched.imports) return;
    const importer = fetched.file ?? fetched.id;
    for (const imported of fetched.imports) {
      if (/^(node|data):/.test(imported)) continue;
      const url = this.normalize(imported);
      const key = requestKey(url, importer);
      if (pending.has(key) || this.isKnown(url)) continue;
      const fetching = this.fetch(url, importer, {
        cached: false,
        startOffset,
      });
      pending.set(key, fetching);
      fetching.then(
        (next) => this.followInto(pending, next, startOffset),
        // The failure surfaces from take() when the runner requests the same module
        () => {},
      );
    }
  }
}
