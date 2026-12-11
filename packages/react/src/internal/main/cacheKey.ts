import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import type { DevEnvironment } from "vite";
import { SRC_DIR } from "../shared/constants.ts";
import type { RscAdapter, RscTestkitOptions } from "../shared/types.ts";
import { ENTRY_FORMAT_VERSION } from "./cacheStore.ts";
import { ancestors, packageVersion } from "../shared/packageVersion.ts";

const LOCKFILES = [
  "package-lock.json",
  "node_modules/.package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lock",
  "bun.lockb",
];
const KEYED_PACKAGES = ["vite", "react", "react-dom"];
// A dependency of this package, so its version is read from here rather than from the project, which may have another
const OWN_KEYED_PACKAGES = ["@vitejs/plugin-rsc"];

export function sha1(value: string) {
  return createHash("sha1").update(value).digest("hex");
}

function stringifyConfig(value: unknown) {
  return JSON.stringify(value, (_, inner: unknown) =>
    typeof inner === "function" || inner instanceof RegExp ? inner.toString() : inner,
  );
}

function lockfileHash(root: string) {
  for (const dir of ancestors(root)) {
    for (const name of LOCKFILES) {
      const file = path.join(dir, name);
      if (fs.existsSync(file)) return sha1(fs.readFileSync(file, "utf8"));
    }
  }
  return null;
}

export function adapterKey(adapters: RscAdapter[]) {
  return JSON.stringify(
    adapters.map((adapter) => ({
      name: adapter.name,
      serverModules: adapter.server?.modules,
      lazyBarrel: adapter.server?.lazyBarrel,
      serverSetup: adapter.server?.setup,
      clientSetup: adapter.client?.setup,
    })),
  );
}

// Covers what the resolved config does not show: the adapters and local plugins read by the config files
export function cacheKey(options: RscTestkitOptions, configFileContents: string[]) {
  const server = options.server ?? {};
  return stringifyConfig({
    adapters: adapterKey(options.adapters ?? []),
    server: {
      plugins: server.plugins,
      resolve: server.resolve,
      define: server.define,
      lazyBarrel: server.lazyBarrel,
    },
    configFiles: configFileContents,
  });
}

export function environmentKey(environment: DevEnvironment, extra: string) {
  const config = environment.config;
  const require = createRequire(path.join(config.root, "package.json"));
  const ownManifest = path.join(SRC_DIR, "..", "package.json");
  const ownRequire = createRequire(ownManifest);
  const own = JSON.parse(fs.readFileSync(ownManifest, "utf8")) as {
    version: string;
  };
  return sha1(
    stringifyConfig({
      version: ENTRY_FORMAT_VERSION,
      library: own.version,
      versions: Object.fromEntries([
        ...KEYED_PACKAGES.map((name) => [name, packageVersion(require, name)]),
        ...OWN_KEYED_PACKAGES.map((name) => [name, packageVersion(ownRequire, name)]),
      ]),
      nodeEnv: process.env.NODE_ENV ?? "",
      lockfile: lockfileHash(config.root),
      root: config.root,
      mode: config.mode,
      consumer: config.consumer,
      resolve: config.resolve,
      define: config.define,
      oxc: config.oxc,
      plugins: environment.plugins.map((plugin) => plugin.name),
      extra,
    }),
  );
}
