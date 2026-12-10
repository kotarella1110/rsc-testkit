import { isWrappedId } from "../unstable/viteIds.ts";
import type { TransformCache } from "./transformCache.ts";

// Transforms are CPU bound; running too many at once delays the responses to test workers
const CONCURRENCY = 24;

function createLimit(concurrency: number) {
  let active = 0;
  const queue: (() => void)[] = [];
  return async function limit<T>(task: () => Promise<T>): Promise<T> {
    if (active >= concurrency) await new Promise<void>((resolve) => queue.push(resolve));
    active++;
    try {
      return await task();
    } finally {
      active--;
      queue.shift()?.();
    }
  };
}

export class Prefetcher {
  private readonly started = new Map<string, Promise<void>>();
  private readonly background = new Set<Promise<unknown>>();
  private readonly limit = createLimit(CONCURRENCY);
  private closed = false;

  constructor(private readonly cache: TransformCache) {}

  // Failures are dropped here; the real request reports the same error
  start(urls: Promise<string[]>) {
    const task = urls
      .then((resolved) => Promise.all(resolved.map((url) => this.visit(url))))
      .catch(() => {})
      .finally(() => this.background.delete(task));
    this.background.add(task);
  }

  forget() {
    this.started.clear();
  }

  async idle() {
    while (this.background.size > 0) await Promise.all(this.background);
  }

  async close() {
    this.closed = true;
    await this.idle();
  }

  // Do not follow pre-bundled deps or virtual modules. Some virtual modules read state that other transforms fill in
  private visit(url: string): Promise<void> {
    if (this.closed || !url.startsWith("/") || isWrappedId(url)) return Promise.resolve();
    let pending = this.started.get(url);
    if (pending) return pending;
    pending = this.limit(async () => (this.closed ? undefined : this.cache.prepare(url)))
      .then(async (prepared) => {
        await Promise.all(
          (prepared?.module.transformResult?.deps ?? []).map((dep) => this.visit(dep)),
        );
      })
      .catch(() => {});
    this.started.set(url, pending);
    return pending;
  }
}
