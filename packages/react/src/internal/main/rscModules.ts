import type { DevEnvironment, EnvironmentModuleNode, ViteDevServer } from "vite";
import type { FetchFunctionOptions } from "vite/module-runner";
import { RSC_ENTRY } from "../shared/constants.ts";
import type { Invalidations, RelayFetchResult, SerializedBuiltin } from "../shared/protocol.ts";
import type { RscServerBase, RscTestkitOptions } from "../shared/types.ts";
import { serverReferenceKey } from "../unstable/pluginRscManager.ts";
import { idToUrl } from "../unstable/viteIds.ts";
import { onModuleGraphInvalidation } from "../unstable/viteServer.ts";
import { InvalidationLog } from "./invalidationLog.ts";
import { Prefetcher } from "./prefetcher.ts";
import { createRscServer } from "./rscServer.ts";
import { TransformCache, type CacheOptions } from "./transformCache.ts";
import { transformDependencies } from "./transformDependencies.ts";

export type RscModulesConfig = {
  base: RscServerBase;
  options: RscTestkitOptions;
  cacheName: string;
  cache: CacheOptions;
  warmupFiles: string[];
};

export class RscModules {
  readonly environment: DevEnvironment;
  private readonly invalidations = new InvalidationLog();
  private readonly prefetcher: Prefetcher;
  // Once invalidation or prefetching replaces a transform result, the runner must not reuse its local copy
  private readonly handed = new WeakMap<EnvironmentModuleNode, unknown>();

  private constructor(
    private readonly server: ViteDevServer,
    private readonly cache: TransformCache,
    private readonly warmupUrls: string[],
  ) {
    this.environment = server.environments.rsc;
    this.prefetcher = new Prefetcher(cache);
    onModuleGraphInvalidation(this.environment.moduleGraph, {
      module: (mod) => {
        this.invalidations.module(mod.id);
        this.prefetcher.forget();
      },
      all: () => this.invalidations.all(),
    });
  }

  static async create(config: RscModulesConfig) {
    const { base, options, cacheName } = config;
    const server = await createRscServer(base, options, cacheName);
    const cache = await TransformCache.open(server.environments.rsc, config.cache);
    return new RscModules(
      server,
      cache,
      [RSC_ENTRY, ...config.warmupFiles].map((file) => idToUrl(file, base.root)),
    );
  }

  async fetchModule(
    url: string,
    importer: string | null,
    options: FetchFunctionOptions,
  ): Promise<RelayFetchResult> {
    const mod = (await this.cache.prepare(url))?.module;
    // prepare() has already stored the result, so fetchModule alone would let the runner keep a stale copy after an invalidation
    const replaced =
      mod !== undefined && this.handed.has(mod) && this.handed.get(mod) !== mod.transformResult;
    const result: RelayFetchResult = await this.environment.fetchModule(
      url,
      importer ?? undefined,
      replaced ? { ...options, cached: false } : options,
    );
    if (mod) this.handed.set(mod, mod.transformResult);
    if (replaced && "code" in result) result.invalidate = true;
    if ("code" in result && result.id) {
      const deps = this.environment.moduleGraph.getModuleById(result.id)?.transformResult?.deps;
      if (deps?.length) result.imports = deps;
    }
    return result;
  }

  async resolveId(source: string, importer: string | null) {
    return (
      (await this.environment.pluginContainer.resolveId(source, importer ?? undefined))?.id ?? null
    );
  }

  warmup() {
    this.prefetcher.start(Promise.resolve(this.warmupUrls));
  }

  prefetch(source: string, importer: string | null) {
    this.prefetcher.start(
      this.environment.pluginContainer
        .resolveId(source, importer ?? undefined)
        .then((resolved) =>
          resolved && !resolved.external ? [idToUrl(resolved.id, this.server.config.root)] : [],
        ),
    );
  }

  serverReferenceKey(file: string) {
    return serverReferenceKey(this.server.config, file);
  }

  getInvalidations(since: number): Invalidations {
    return this.invalidations.since(since);
  }

  getBuiltins(): SerializedBuiltin[] {
    return this.environment.config.resolve.builtins.map((builtin) =>
      typeof builtin === "string"
        ? { type: "string", value: builtin }
        : { type: "RegExp", source: builtin.source, flags: builtin.flags },
    );
  }

  invalidateFile(file: string) {
    const graph = this.environment.moduleGraph;
    for (const mod of graph.getModulesByFile(file) ?? []) graph.invalidateModule(mod);
    // Their transform output depends on the file without importing it (imports rewritten past a barrel)
    for (const id of transformDependencies(this.environment)?.fileChanged(file) ?? []) {
      const mod = graph.getModuleById(id);
      if (mod) graph.invalidateModule(mod);
    }
  }

  // Files of the modules whose transform read the file, which tests evaluate instead of the file itself
  filesReading(file: string) {
    return (transformDependencies(this.environment)?.modulesReading(file) ?? []).map((id) =>
      id.replace(/[?#].*$/, ""),
    );
  }

  idle() {
    return this.prefetcher.idle();
  }

  async close() {
    await this.prefetcher.close();
    await this.cache.close();
    await this.server.close();
  }
}
