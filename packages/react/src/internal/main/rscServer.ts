import path from "node:path";
import rsc from "@vitejs/plugin-rsc";
import {
  createServer,
  mergeConfig,
  type InlineConfig,
  type Plugin,
  type ResolvedConfig,
} from "vite";
import { PLUGIN_NAME, RSC_ENTRY } from "../shared/constants.ts";
import type { RscServerBase, RscTestkitOptions } from "../shared/types.ts";
import { combineAdapters } from "./adapters.ts";
import { lazyBarrelPlugin } from "./lazyBarrel.ts";
import { TRANSFORM_DEPENDENCIES_PLUGIN, TransformDependencies } from "./transformDependencies.ts";
import { ownPluginRscOnServer } from "../unstable/ownPluginRsc.ts";

const JSX_KEYS = [
  "runtime",
  "importSource",
  "pragma",
  "pragmaFrag",
  "throwIfNamespace",
  "pure",
] as const;

function pickJsx(config: ResolvedConfig) {
  const jsx = (config.oxc ? config.oxc.jsx : undefined) as
    | Record<string, unknown>
    | string
    | undefined;
  if (!jsx || typeof jsx !== "object") return undefined;
  // Development-only options such as refresh do not apply on the rsc side
  return Object.fromEntries(JSX_KEYS.filter((key) => key in jsx).map((key) => [key, jsx[key]]));
}

export function serverBaseFromConfig(
  config: ResolvedConfig,
  define: Record<string, unknown>,
): RscServerBase {
  return {
    root: config.root,
    mode: config.mode,
    cacheDir: config.cacheDir,
    envDir: config.envDir,
    envPrefix: config.envPrefix,
    alias: config.resolve.alias.map((alias) => ({ ...alias })),
    define,
    jsx: pickJsx(config),
  };
}

function serverModulesPlugin(modules: Record<string, string>): Plugin {
  return {
    name: `${PLUGIN_NAME}:server-modules`,
    // An externalized module is loaded by Node without resolution, so replaced specifiers must not be externalized
    configEnvironment(name) {
      if (name === "rsc") return { resolve: { noExternal: Object.keys(modules) } };
    },
    // plugin-rsc also takes over node_modules resolution with order: "pre", so this has to come first in the same phase
    resolveId: {
      order: "pre",
      handler(source) {
        if (this.environment.name === "rsc" && Object.hasOwn(modules, source))
          return modules[source];
      },
    },
  };
}

// Only the rsc environment is used. Pre-bundling for client and ssr would spend time scanning unused dependencies
const skipUnusedOptimizer: Plugin = {
  name: `${PLUGIN_NAME}:skip-unused-optimizer`,
  enforce: "post",
  configEnvironment(name, config) {
    if (name === "rsc") return;
    config.optimizeDeps ??= {};
    config.optimizeDeps.include = [];
    config.optimizeDeps.noDiscovery = true;
  },
};

// Source maps of node_modules are inlined as base64 when handed to the runner and outgrow the code, which costs on disk, on the socket and in parsing.
// When a later plugin returns its own map, Vite drops the earlier one instead of combining them, so replace it with an empty map first.
// Returning the code unchanged would keep the original map, so append a newline (line numbers stay the same)
const dropDependencySourceMaps: Plugin = {
  name: `${PLUGIN_NAME}:drop-dependency-source-maps`,
  enforce: "pre",
  transform(code, id) {
    if (this.environment.name !== "rsc" || !id.includes("/node_modules/")) return;
    return { code: `${code}\n`, map: { mappings: "" } };
  },
};

export function createRscServer(
  base: RscServerBase,
  options: RscTestkitOptions,
  cacheName = PLUGIN_NAME,
) {
  const adapters = combineAdapters(options.adapters ?? []);
  const dependencies = new TransformDependencies();
  const lazyBarrel = options.server?.lazyBarrel ?? adapters.lazyBarrel;
  const config: InlineConfig = {
    configFile: false,
    root: base.root,
    mode: base.mode,
    envDir: base.envDir,
    envPrefix: base.envPrefix,
    // Keep pre-bundling apart from Vitest's own: sharing the directory lets each optimizer delete the other's results
    cacheDir: path.join(base.cacheDir, cacheName),
    logLevel: "warn",
    clearScreen: false,
    appType: "custom",
    resolve: { alias: base.alias },
    define: base.define,
    oxc: base.jsx ? { jsx: base.jsx } : undefined,
    plugins: [
      dropDependencySourceMaps,
      ownPluginRscOnServer(),
      serverModulesPlugin(adapters.serverModules),
      skipUnusedOptimizer,
      rsc({
        serverHandler: false,
        rscCssTransform: false,
        entries: { rsc: RSC_ENTRY },
      }),
      { name: TRANSFORM_DEPENDENCIES_PLUGIN, api: { dependencies } },
      // After plugin-rsc, so "use client" modules are already replaced by their references
      ...(lazyBarrel ? [lazyBarrelPlugin(dependencies)] : []),
      ...(options.server?.plugins?.() ?? []),
      ...adapters.serverPlugins(),
    ],
    server: {
      middlewareMode: true,
      hmr: false,
      ws: false,
      watch: null,
      preTransformRequests: false,
    },
  };
  const extra = options.server;
  return createServer(
    extra?.resolve || extra?.define
      ? mergeConfig(config, {
          resolve: extra.resolve ?? {},
          define: extra.define ?? {},
        })
      : config,
  );
}
