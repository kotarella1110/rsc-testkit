import fs from "node:fs";
import path from "node:path";
import type { PluginOption } from "vite";
import type { TestProject, VitestPluginContext } from "vitest/node";
import { combineAdapters } from "./internal/main/adapters.ts";
import { adapterKey, cacheKey } from "./internal/main/cacheKey.ts";
import { clientPlugins } from "./internal/main/clientTransforms.ts";
import { RscRelay, socketPathFor } from "./internal/main/relay.ts";
import { serverBaseFromConfig } from "./internal/main/rscServer.ts";
import type { CacheOptions } from "./internal/main/transformCache.ts";
import {
  CLIENT_SETUP,
  PACKAGE_NAME,
  PLUGIN_NAME,
  PROVIDE_KEY,
} from "./internal/shared/constants.ts";
import type { ProvidedState, RscTestkitOptions } from "./internal/shared/types.ts";
import {
  addWatchTrigger,
  fsModuleCacheRoot,
  onWatchedFileChange,
} from "./internal/unstable/vitest.ts";

export type { RscTestkitOptions } from "./internal/shared/types.ts";

type TestConfig = {
  setupFiles?: string | string[];
  server?: { deps?: { inline?: (string | RegExp)[] | true } };
};

function toArray<T>(value: T | T[] | undefined): T[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function readOrEmpty(file: string) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

// Stored under Vitest's fsModuleCache directory so vitest --clearCache and lockfile changes clear it too
function cacheOptionsFor(project: TestProject, options: RscTestkitOptions): CacheOptions {
  const key = cacheKey(options, project.vite.config.configFileDependencies.map(readOrEmpty));
  if (!(options.transformCache ?? project.config.fsModuleCache)) return { key };
  return {
    key,
    directory: path.join(fsModuleCacheRoot(project), PLUGIN_NAME, project.hash),
  };
}

export function rscTestkit(options: RscTestkitOptions = {}): PluginOption[] {
  const adapters = combineAdapters(options.adapters ?? []);
  let userDefine: Record<string, unknown> = {};
  let relay: RscRelay | undefined;

  async function startRelay({ project, defineCacheKeyGenerator }: VitestPluginContext) {
    const config = project.vite.config;
    const serverSetupFiles = (options.server?.setupFiles ?? []).map((file) =>
      path.resolve(config.root, file),
    );
    const current = new RscRelay({
      base: serverBaseFromConfig(config, userDefine),
      options,
      // Projects with the same root must not share a pre-bundling directory
      cacheName: `${PLUGIN_NAME}/${project.hash}`,
      socketPath: socketPathFor(project.tmpDir, project.hash),
      cache: cacheOptionsFor(project, options),
      // Listed in the order they are loaded before the first render
      warmupFiles: [...adapters.serverSetups, ...serverSetupFiles],
    });
    relay = current;
    // The test-side transforms (loading clientSetup, rewriting mocks) also depend on the adapters
    const clientKey = adapterKey(options.adapters ?? []);
    defineCacheKeyGenerator(() => clientKey);
    await current.listen();
    onWatchedFileChange(project, (file) => void current.invalidate(file));
    addWatchTrigger(project, (file) => current.testFilesUsing(file));
    // Close the old server both when Vitest restarts on config changes and when it exits
    project.vitest.onServerRestart(() => current.close());
    project.vitest.onClose(() => current.close());

    const state: ProvidedState = {
      root: config.root,
      socketPath: current.socketPath,
      serverSetupFiles,
      serverModules: adapters.serverModules,
      serverSetups: adapters.serverSetups,
      clientSetups: adapters.clientSetups,
      serverIsolation: options.server?.isolation ?? "file",
      workerIsolated: project.config.isolate,
    };
    project.provide(PROVIDE_KEY as never, state as never);
  }

  return [
    {
      name: PLUGIN_NAME,
      enforce: "pre",
      config(config) {
        // Vitest removes define from the config and passes it on in another form, so copy it before that happens
        userDefine = { ...config.define };
        const test = ((config as { test?: TestConfig }).test ??= {});
        test.setupFiles = [CLIENT_SETUP, ...adapters.clientSetups, ...toArray(test.setupFiles)];
        // Installed in node_modules, the package would be externalized and its import() calls for Client Components
        // and adapter setup files would bypass Vite, failing on .tsx files and on root-relative ids
        const deps = ((test.server ??= {}).deps ??= {});
        if (deps.inline !== true) deps.inline = [...(deps.inline ?? []), PACKAGE_NAME];
      },
      configureVitest(context) {
        return startRelay(context);
      },
    },
    ...clientPlugins((file) => {
      if (!relay)
        throw new Error(
          `[${PACKAGE_NAME}] The rsc server is not running yet. Use rscTestkit() through Vitest.`,
        );
      return relay.serverReferenceKey(file);
    }),
    ...adapters.clientPlugins(),
  ];
}
