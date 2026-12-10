import { expect } from "vitest";
import type { ModuleRunner } from "vite/module-runner";
import { PACKAGE_NAME, RSC_ENTRY } from "../shared/constants.ts";
import type { ServerHooks, ServerSetupModule } from "../shared/types.ts";
import { setEnvironmentRunnerImport } from "../unstable/pluginRsc.ts";
import { activateMocks, clearMocks } from "./mocks.ts";
import { collectUsedFiles, dropInvalidated, getRunner, resetModules } from "./runner.ts";
import { getConnection, getProvided, idToUrl, state, type Unit } from "./state.ts";

async function loadServerHooks(runner: ModuleRunner, files: string[]): Promise<ServerHooks> {
  const modules = (await Promise.all(
    files.map((file) => runner.import(idToUrl(file))),
  )) as ServerSetupModule[];
  return {
    wrapRequest: modules.flatMap((mod) => mod.wrapRequest ?? []),
    onError: modules.flatMap((mod) => mod.onError ?? []),
    prepareRenderAfterAction: modules.flatMap((mod) => mod.prepareRenderAfterAction ?? []),
  };
}

async function startUnit(): Promise<Unit> {
  const provided = getProvided();
  const connection = await getConnection();
  const runner = getRunner();
  state.invalidationVersion = await dropInvalidated(
    (since) => connection.request("getInvalidations", since),
    runner.evaluatedModules,
    state.invalidationVersion,
  );
  state.ahead?.clear();
  // Record the files used so far before re-evaluating within the same file; files of another test file are not recorded
  const testFile = expect.getState().testPath;
  if (testFile && state.testFile === testFile) collectUsedFiles(runner);
  state.testFile = testFile;
  setEnvironmentRunnerImport((environmentName, id) => {
    if (environmentName !== "rsc")
      throw new Error(
        `[${PACKAGE_NAME}] import.meta.viteRsc cannot load the ${environmentName} environment. Only the rsc environment is available in tests.`,
      );
    return runner.import(id);
  });
  resetModules(runner, await activateMocks(connection));

  const entry = await runner.import<Unit["entry"]>(idToUrl(RSC_ENTRY));
  const hooks = await loadServerHooks(runner, provided.serverSetups);
  for (const file of provided.serverSetupFiles) await runner.import(idToUrl(file));
  return { entry, hooks };
}

export function getUnit() {
  state.unit ??= startUnit().catch((error) => {
    state.unit = undefined;
    throw error;
  });
  return state.unit;
}

export function endUnit() {
  state.unit = undefined;
}

export async function importServerModule(specifier: string, importer: string | undefined) {
  const connection = await getConnection();
  const id = await connection.request("resolveId", specifier, importer ?? null);
  if (!id)
    throw new Error(
      `[${PACKAGE_NAME}] Could not resolve ${JSON.stringify(specifier)} from ${importer} on the server. Check the path and that the module exists under the react-server condition.`,
    );
  return getRunner().import<Record<string, unknown>>(idToUrl(id));
}

// Prefetching only saves time, so failures stay out of the test; the real load reports the same failure
function requestInBackground(
  send: (connection: Awaited<ReturnType<typeof getConnection>>) => Promise<unknown>,
) {
  Promise.resolve()
    .then(getConnection)
    .then(
      (connection) => send(connection).catch(() => {}),
      () => {},
    );
}

// Evaluates the rsc entry and the adapters' server setup in a hook, so the first test of a file does not spend its
// timeout on it while other workers compete for the CPU. They are not user modules, so units keep them
export async function preloadServerModules() {
  const runner = getRunner();
  await Promise.all(
    [RSC_ENTRY, ...getProvided().serverSetups].map((file) => runner.import(idToUrl(file))),
  );
}

export function requestWarmup() {
  state.serverComponentsRequested = true;
  requestInBackground((connection) => connection.request("warmup"));
}

export function requestPrefetch(specifier: string, importer: string | undefined) {
  requestInBackground((connection) => connection.request("prefetch", specifier, importer ?? null));
}

async function reportUsedFiles() {
  const testFile = state.testFile;
  if (!testFile || !state.runner || !state.connection) return;
  collectUsedFiles(state.runner);
  const files = [...state.usedFiles];
  state.testFile = undefined;
  state.usedFiles = new Set();
  await (await state.connection).request("reportDependencies", testFile, files);
}

export async function endFile() {
  endUnit();
  clearMocks();
  await reportUsedFiles();
  if (!getProvided().workerIsolated) return;
  const connection = state.connection;
  const runner = state.runner;
  state.connection = undefined;
  state.runner = undefined;
  state.invalidationVersion = undefined;
  state.urlToId.clear();
  state.ahead = undefined;
  await runner?.close();
  (await connection)?.close();
}
