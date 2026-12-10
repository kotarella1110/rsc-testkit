import {
  ESModulesEvaluator,
  ModuleRunner,
  createNodeImportMeta,
  ssrExportNameKey,
  type EvaluatedModuleNode,
  type EvaluatedModules,
  type FetchFunctionOptions,
  type FetchResult,
} from "vite/module-runner";
import { upstreamMismatch } from "./upstreamMismatch.ts";

// Everything that relies on unexported internals of Vite's ModuleRunner (transport payloads, the evaluated module tables) lives here

export type RunnerRequests = {
  fetchModule(
    url: string,
    importer: string | undefined,
    options: FetchFunctionOptions,
  ): Promise<FetchResult>;
  getBuiltins(): Promise<unknown[]>;
};

// Answers the requests ModuleRunner sends through its transport
export function createInvoke(requests: RunnerRequests) {
  return async (payload: unknown) => {
    const { name, data } = (payload as { data: { name: string; data: unknown[] } }).data;
    try {
      if (name === "getBuiltins") return { result: await requests.getBuiltins() };
      if (name === "fetchModule") {
        const [url, importer, options] = data as [
          string,
          string | undefined,
          FetchFunctionOptions | undefined,
        ];
        return { result: await requests.fetchModule(url, importer, options ?? {}) };
      }
      throw upstreamMismatch(
        "vite",
        "moduleRunner.ts",
        `the transport invoke ${JSON.stringify(name)}`,
      );
    } catch (error) {
      return { error };
    }
  };
}

export function createModuleRunner(requests: RunnerRequests) {
  return new ModuleRunner(
    {
      transport: { invoke: createInvoke(requests) },
      hmr: false,
      createImportMeta: createNodeImportMeta,
      sourcemapInterceptor: "prepareStackTrace",
    },
    new ESModulesEvaluator(),
  );
}

export function forgetModule(modules: EvaluatedModules, mod: EvaluatedModuleNode) {
  modules.idToModuleMap.delete(mod.id);
  for (const [url, node] of modules.urlToIdModuleMap)
    if (node === mod) modules.urlToIdModuleMap.delete(url);
  if (mod.file) modules.fileToModulesMap.get(mod.file)?.delete(mod);
}

// Keep the transform result (meta) and only reset evaluation; dropping meta would fetch the transformed code again on the next import
export function resetEvaluation(mod: EvaluatedModuleNode) {
  mod.evaluated = false;
  mod.promise = undefined;
  mod.exports = undefined;
  mod.imports.clear();
}

export function exportAllCode(expression: string) {
  return [
    `const __exports = await ${expression};`,
    `for (const __key of Object.keys(__exports)) ${ssrExportNameKey}(__key, () => __exports[__key]);`,
  ].join("\n");
}
