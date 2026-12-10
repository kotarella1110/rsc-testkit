import type {
  DevEnvironment,
  EnvironmentModuleGraph,
  EnvironmentModuleNode,
  TransformResult,
} from "vite";
import { upstreamMismatch } from "./upstreamMismatch.ts";
import { unwrapId } from "./viteIds.ts";

// Everything that relies on unexported internals of the Vite dev server (patched container and module graph methods, internal state) lives here

type ResolveId = DevEnvironment["pluginContainer"]["resolveId"];

// Resolution results are not visible to a plugin's resolveId, so the container call is wrapped instead.
// Resolving through the returned original resolveId does not call onResolved
export function interceptResolveId(
  environment: DevEnvironment,
  onResolved: (source: string, importer: string, id: string | null) => void,
): ResolveId {
  const container = environment.pluginContainer;
  const original: ResolveId = container.resolveId.bind(container);
  container.resolveId = async (source, importer, options) => {
    const resolved = await original(source, importer, options);
    if (importer) onResolved(source, importer, resolved?.id ?? null);
    return resolved;
  };
  return original;
}

// Storing a result on a module in the middle of a soft invalidation (only importers rewritten) breaks Vite's internal assumptions
export function isSoftInvalidated(mod: EnvironmentModuleNode) {
  return typeof (mod as { invalidationState?: unknown }).invalidationState === "object";
}

// Like Vitest's fsModuleCache, put a result obtained without transforming into the module graph so fetchModule uses it as is
export async function setTransformResult(
  graph: EnvironmentModuleGraph,
  mod: EnvironmentModuleNode,
  result: TransformResult,
) {
  const imported = await Promise.all(
    (result.deps ?? [])
      .filter((dep) => dep.startsWith("/"))
      .map((dep) => graph.ensureEntryFromUrl(unwrapId(dep)).catch(() => null)),
  );
  for (const child of imported) {
    if (!child) continue;
    child.importers.add(mod);
    mod.importedModules.add(child);
  }
  // Another request may have transformed the module while this one waited
  mod.transformResult ??= result;
}

// Re-pre-bundling (invalidateAll) and propagation to importers happen inside Vite, not only through the watcher, so wrap the graph methods
export function onModuleGraphInvalidation(
  graph: EnvironmentModuleGraph,
  listener: {
    module: (mod: EnvironmentModuleNode) => void;
    all: () => void;
  },
) {
  if (typeof graph.invalidateModule !== "function" || typeof graph.invalidateAll !== "function")
    throw upstreamMismatch(
      "vite",
      "viteServer.ts",
      "the invalidateModule and invalidateAll methods of the module graph",
    );
  const invalidateModule = graph.invalidateModule.bind(graph);
  const invalidateAll = graph.invalidateAll.bind(graph);
  graph.invalidateModule = (mod, ...rest) => {
    listener.module(mod);
    return invalidateModule(mod, ...rest);
  };
  graph.invalidateAll = () => {
    invalidateAll();
    listener.all();
  };
}
