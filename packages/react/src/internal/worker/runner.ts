import type {
  EvaluatedModuleNode,
  EvaluatedModules,
  FetchFunctionOptions,
  FetchResult,
  ModuleRunner,
} from "vite/module-runner";
import type { Invalidations } from "../shared/protocol.ts";
import { SRC_DIR } from "../shared/constants.ts";
import { createModuleRunner, forgetModule, resetEvaluation } from "../unstable/moduleRunner.ts";
import { unwrapId } from "../unstable/viteIds.ts";
import type { RelayConnection } from "./connection.ts";
import { FetchAhead, isBareSpecifier, requestKey } from "./fetchAhead.ts";
import {
  exposeMockExports,
  findMock,
  isMockModule,
  mockModule,
  parseOriginalUrl,
} from "./mocks.ts";
import { getConnection, getProvided, idToUrl, state, stripQuery } from "./state.ts";

// Local results that survived the invalidation check at the start of the unit are still valid
const CACHED_LOCALLY: FetchResult = { cache: true };

function resolveUrl(connection: RelayConnection, url: string, importer: string | undefined) {
  const key = requestKey(url, importer);
  let resolved = state.urlToId.get(key);
  if (!resolved) {
    const id = unwrapId(url);
    resolved = id.startsWith("\0")
      ? Promise.resolve(id)
      : connection.request("resolveId", id, importer ?? null).catch(() => null);
    state.urlToId.set(key, resolved);
  }
  return resolved;
}

// Externalized packages (such as next when it is not in the package.json of cwd) skip the resolve plugins, so replace them here
function replaceServerModule(url: string) {
  const serverModules = getProvided().serverModules;
  return isBareSpecifier(url) && Object.hasOwn(serverModules, url)
    ? idToUrl(serverModules[url])
    : url;
}

function fetchFromRelay(url: string, importer: string | undefined, options: FetchFunctionOptions) {
  return getConnection().then((connection) =>
    connection.request("fetchModule", url, importer ?? null, options),
  );
}

function getAhead(runner: ModuleRunner) {
  state.ahead ??= new FetchAhead(
    fetchFromRelay,
    (url) => !!runner.evaluatedModules.getModuleByUrl(url)?.meta,
    replaceServerModule,
  );
  return state.ahead;
}

async function fetchModule(
  runner: ModuleRunner,
  url: string,
  importer: string | undefined,
  options: FetchFunctionOptions,
): Promise<FetchResult> {
  const original = parseOriginalUrl(url);
  if (original) {
    if (options.cached) return CACHED_LOCALLY;
    return fetchFromRelay(original[0], original[1], options);
  }
  url = replaceServerModule(url);
  if (state.activeMocks.size > 0) {
    const id = await resolveUrl(await getConnection(), url, importer);
    const mock = id ? findMock(id) : undefined;
    if (mock) return mockModule(mock, url, importer);
  }
  // The runner still holds the mock module for a URL mocked in the previous unit; a cached request would never return the real module
  const existing = runner.evaluatedModules.getModuleByUrl(url);
  if (options.cached && !(existing && isMockModule(existing.id))) return CACHED_LOCALLY;
  // Checked after the mock lookup so a mocked URL never gets the prefetched real module
  const ahead = getAhead(runner).take(url, importer);
  if (ahead) return ahead;
  const result = await fetchFromRelay(url, importer, {
    ...options,
    cached: false,
  });
  getAhead(runner).follow(result, options.startOffset);
  return result;
}

export function getRunner() {
  if (state.runner) return state.runner;
  const runner: ModuleRunner = createModuleRunner({
    fetchModule: (url, importer, options) => fetchModule(runner, url, importer, options),
    getBuiltins: async () => (await getConnection()).request("getBuiltins"),
  });
  exposeMockExports((url) => runner.import(url));
  state.runner = runner;
  return runner;
}

export async function dropInvalidated(
  getInvalidations: (since: number) => Promise<Invalidations>,
  modules: EvaluatedModules,
  since: number | undefined,
) {
  const invalidations = await getInvalidations(since ?? 0);
  // A new runner holds no results yet, so only the version needs recording
  if (since === undefined) return invalidations.version;
  const stale = invalidations.all
    ? [...modules.idToModuleMap.values()]
    : invalidations.ids.flatMap((id) => modules.getModuleById(id) ?? []);
  for (const mod of stale) modules.invalidateModule(mod);
  return invalidations.version;
}

// The tests of this package keep their fixtures under src, so those directories count as user code
const TEST_DIRECTORY = /\/__(tests|fixtures)__\//;

function isOwnModule(id: string) {
  return id.startsWith(`${SRC_DIR}/`) && !TEST_DIRECTORY.test(id.slice(SRC_DIR.length));
}

function isUserModule(id: string) {
  return (
    !id.startsWith("\0") &&
    !id.startsWith("file:") &&
    !id.includes("/node_modules/") &&
    !isOwnModule(id)
  );
}

// Recorded so that in watch mode a change to a file only the rsc side reads can be traced back to test files
export function collectUsedFiles(runner: ModuleRunner) {
  for (const mod of runner.evaluatedModules.idToModuleMap.values()) {
    if (mod.file && mod.evaluated && isUserModule(mod.id)) state.usedFiles.add(mod.file);
  }
}

// Modules in node_modules (React, the plugin-rsc runtime) are kept to avoid re-evaluating them for every unit
export function resetModules(runner: ModuleRunner, changedMockIds: Set<string>) {
  const modules = runner.evaluatedModules;
  const stale = new Set<EvaluatedModuleNode>();
  const queue: EvaluatedModuleNode[] = [];
  for (const mod of modules.idToModuleMap.values()) {
    if (isUserModule(mod.id) || isMockModule(mod.id)) stale.add(mod);
    if (changedMockIds.has(stripQuery(mod.id))) queue.push(mod);
  }
  // Modules in node_modules that import a newly mocked or unmocked module would otherwise keep the previous exports
  while (queue.length > 0) {
    const mod = queue.pop()!;
    for (const importerId of mod.importers) {
      const importer = modules.getModuleById(importerId);
      if (importer && !stale.has(importer)) {
        stale.add(importer);
        queue.push(importer);
      }
    }
  }
  for (const mod of stale) {
    if (isMockModule(mod.id)) forgetModule(modules, mod);
    else resetEvaluation(mod);
  }
}
