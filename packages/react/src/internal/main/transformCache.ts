import fs from "node:fs";
import type { DevEnvironment, EnvironmentModuleNode, TransformResult } from "vite";
import { PACKAGE_NAME } from "../shared/constants.ts";
import { STATEFUL_TRANSFORM_MARKERS } from "../unstable/pluginRsc.ts";
import { unwrapId } from "../unstable/viteIds.ts";
import {
  interceptResolveId,
  isSoftInvalidated,
  setTransformResult,
} from "../unstable/viteServer.ts";
import { environmentKey, sha1 } from "./cacheKey.ts";
import {
  CacheStore,
  ENTRY_FORMAT_VERSION,
  type FileRecord,
  type ResolveRecord,
} from "./cacheStore.ts";
import { transformDependencies, type TransformDependencies } from "./transformDependencies.ts";

export type PrepareOutcome = "memory" | "disk" | "transform" | "unsaved";

export type CacheOptions = {
  // Without a directory nothing is written to disk and the cache only passes transforms through
  directory?: string;
  key: string;
};

function cleanUrl(id: string) {
  return id.replace(/[?#].*$/, "");
}

async function fileHash(file: string) {
  try {
    return sha1(await fs.promises.readFile(file, "utf8"));
  } catch {
    return null;
  }
}

class ResolveRecorder {
  private readonly records = new Map<string, Map<string, ResolveRecord>>();
  private readonly transforming = new Map<string, number>();

  record(source: string, importer: string, id: string | null) {
    const owner = cleanUrl(importer);
    if (!this.transforming.has(owner)) return;
    let records = this.records.get(owner);
    if (!records) this.records.set(owner, (records = new Map()));
    records.set(`${importer}\0${source}`, [source, importer, id]);
  }

  // Transforms of the same module can overlap, so keep the records until the last one finishes
  async during(owner: string, transform: () => Promise<unknown>) {
    this.transforming.set(owner, (this.transforming.get(owner) ?? 0) + 1);
    try {
      await transform();
    } finally {
      const count = this.transforming.get(owner)! - 1;
      if (count === 0) this.transforming.delete(owner);
      else this.transforming.set(owner, count);
    }
    const recorded = [...(this.records.get(owner)?.values() ?? [])];
    if (!this.transforming.has(owner)) this.records.delete(owner);
    return recorded;
  }
}

export class TransformCache {
  private readonly preparing = new Map<EnvironmentModuleNode, Promise<PrepareOutcome>>();
  private readonly saving = new Map<string, Promise<void>>();
  private readonly recorder = new ResolveRecorder();
  private readonly resolveId: DevEnvironment["pluginContainer"]["resolveId"];
  private readonly dependencies: TransformDependencies | undefined;

  private constructor(
    private readonly environment: DevEnvironment,
    private readonly store: CacheStore | undefined,
    private readonly key: string,
  ) {
    this.dependencies = transformDependencies(environment);
    const container = environment.pluginContainer;
    // Some plugins fill state as a side effect of resolution (plugin-rsc's packageSources), so the specifiers are recorded and resolved again on restore
    this.resolveId = store
      ? interceptResolveId(environment, (source, importer, id) =>
          this.recorder.record(source, importer, id),
        )
      : container.resolveId.bind(container);
  }

  static async open(environment: DevEnvironment, options: CacheOptions) {
    if (!options.directory) return new TransformCache(environment, undefined, "");
    try {
      const key = environmentKey(environment, options.key);
      const store = await CacheStore.open(options.directory, key);
      return new TransformCache(environment, store, key);
    } catch (error) {
      environment.logger.warn(
        `[${PACKAGE_NAME}] Could not prepare the transform cache directory ${options.directory}, so transforms will not be saved to disk. Check that the directory is writable: ${String(error)}`,
      );
      return new TransformCache(environment, undefined, "");
    }
  }

  // Specifiers that do not start with "/" are externalized and left alone
  async prepare(
    url: string,
  ): Promise<{ outcome: PrepareOutcome; module: EnvironmentModuleNode } | undefined> {
    if (!url.startsWith("/")) return undefined;
    const unwrapped = unwrapId(url);
    const mod = await this.environment.moduleGraph.ensureEntryFromUrl(unwrapped);
    if (mod.transformResult) return { outcome: "memory", module: mod };
    let pending = this.preparing.get(mod);
    if (!pending) {
      pending = this.load(mod, unwrapped).finally(() => this.preparing.delete(mod));
      this.preparing.set(mod, pending);
    }
    return { outcome: await pending, module: mod };
  }

  private async load(mod: EnvironmentModuleNode, url: string): Promise<PrepareOutcome> {
    const key = await this.moduleKey(mod);
    if (key && (await this.restore(mod, key))) return "disk";
    const resolves = await this.recorder.during(cleanUrl(mod.id!), () =>
      this.environment.transformRequest(url),
    );
    if (!key) return "unsaved";
    if (mod.transformResult) this.save(key, mod, mod.transformResult, resolves);
    return "transform";
  }

  private async moduleKey(mod: EnvironmentModuleNode) {
    if (!this.store || !mod.id || !mod.file) return undefined;
    if (mod.id.startsWith("\0") || isSoftInvalidated(mod)) return undefined;
    const optimizer = this.environment.depsOptimizer;
    if (optimizer?.isOptimizedDepFile(mod.id)) return undefined;
    let source: string;
    try {
      source = await fs.promises.readFile(mod.file, "utf8");
    } catch {
      return undefined;
    }
    if (STATEFUL_TRANSFORM_MARKERS.some((marker) => source.includes(marker))) return undefined;
    // Re-pre-bundling changes browserHash, so it is read every time a key is built
    return sha1(
      [
        this.key,
        mod.id,
        source,
        this.environment.config.cacheDir,
        optimizer?.metadata.browserHash ?? "",
      ].join("\0"),
    );
  }

  // Restore only when every recorded resolution still matches; a new file can change where a specifier resolves.
  // Files read during the transform (barrels followed by the import rewrite) must still have the same contents
  private async restore(mod: EnvironmentModuleNode, key: string) {
    const entry = await this.store!.read(key, mod.id!);
    if (!entry) return false;
    const same = await Promise.all([
      ...entry.resolves.map(async ([source, importer, id]) => {
        try {
          return ((await this.resolveId(source, importer))?.id ?? null) === id;
        } catch {
          return false;
        }
      }),
      ...entry.files.map(async ([file, hash]) => (await fileHash(file)) === hash),
    ]);
    if (!same.every(Boolean)) return false;
    this.dependencies?.restore(mod.id!, {
      files: entry.files.map(([file]) => file),
      resolves: [],
    });
    if (mod.transformResult) return true;
    await setTransformResult(this.environment.moduleGraph, mod, {
      code: entry.code,
      map: entry.map,
      deps: entry.deps,
      dynamicDeps: entry.dynamicDeps,
      ...(entry.ssr === undefined ? {} : { ssr: entry.ssr }),
    });
    return true;
  }

  private save(
    key: string,
    mod: EnvironmentModuleNode,
    result: TransformResult,
    resolves: ResolveRecord[],
  ) {
    if (this.saving.has(key)) return;
    const inputs = this.dependencies?.of(mod.id!) ?? { files: [], resolves: [] };
    // A failed write only means transforming again next time, so it must not fail the test
    const writing = Promise.all(
      inputs.files.map(async (file): Promise<FileRecord> => [file, await fileHash(file)]),
    )
      .then((files) =>
        this.store!.write({
          version: ENTRY_FORMAT_VERSION,
          key,
          id: mod.id!,
          url: mod.url,
          file: mod.file,
          code: result.code,
          map: result.map,
          deps: result.deps,
          dynamicDeps: result.dynamicDeps,
          ssr: (result as { ssr?: boolean }).ssr,
          resolves: [...resolves, ...inputs.resolves],
          files,
        }),
      )
      .catch(() => {})
      .finally(() => this.saving.delete(key));
    this.saving.set(key, writing);
  }

  async close() {
    await Promise.all(this.saving.values());
  }
}
