import { spawn } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { RscModules } from "../internal/main/rscModules.ts";
import { createRscServer } from "../internal/main/rscServer.ts";
import { cacheKey } from "../internal/main/cacheKey.ts";
import { TransformCache, type PrepareOutcome } from "../internal/main/transformCache.ts";
import type { RscServerBase, RscTestkitOptions } from "../internal/shared/types.ts";
import { idToUrl } from "../internal/unstable/viteIds.ts";

const here = import.meta.dirname;
const tmp = path.join(here, "tmp");
const packageRoot = path.resolve(here, "../..");

export function createApp() {
  fs.mkdirSync(tmp, { recursive: true });
  const root = fs.mkdtempSync(path.join(tmp, "app-"));
  fs.cpSync(path.join(here, "app"), root, { recursive: true });
  return {
    root,
    cacheDirectory: path.join(root, ".cache"),
    file: (name: string) => path.join(root, name),
    remove: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

export const intersectionObserverAsSource: RscTestkitOptions = {
  server: {
    plugins: () => [
      {
        name: "test:no-external",
        configEnvironment(name) {
          if (name === "rsc")
            return {
              resolve: { noExternal: ["react-intersection-observer"] },
            };
        },
      },
    ],
  },
};

export type Run = {
  outcomes: Map<string, PrepareOutcome>;
  codes: Map<string, string>;
  relative: (outcomes?: Map<string, PrepareOutcome>) => Record<string, string>;
};

export function serverBase(
  root: string,
  {
    define = {},
    alias = [],
  }: {
    define?: Record<string, unknown>;
    alias?: { find: string; replacement: string }[];
  } = {},
): RscServerBase {
  return {
    root,
    mode: "test",
    // Shared because rebuilding pre-bundled deps per app is slow
    cacheDir: path.join(packageRoot, "node_modules/.vite/cache-test"),
    envDir: root,
    envPrefix: undefined,
    alias,
    define,
    jsx: undefined,
  };
}

export async function startModules(
  app: { root: string; cacheDirectory: string },
  warmupFiles: string[] = [],
  options: RscTestkitOptions = {},
) {
  const modules = await RscModules.create({
    base: serverBase(app.root),
    options,
    cacheName: "rsc-testkit",
    cache: { directory: app.cacheDirectory, key: cacheKey({}, []) },
    warmupFiles,
  });
  return {
    modules,
    url: (file: string) => idToUrl(path.join(app.root, file), app.root),
    isTransformed: async (url: string) =>
      !!(await modules.environment.moduleGraph.getModuleByUrl(url))?.transformResult,
    close: () => modules.close(),
  };
}

export async function run(
  app: { root: string; cacheDirectory: string },
  entry: string,
  {
    options = {},
    define = {},
    alias = [],
  }: {
    options?: RscTestkitOptions;
    define?: Record<string, unknown>;
    alias?: { find: string; replacement: string }[];
  } = {},
): Promise<Run> {
  const server = await createRscServer(serverBase(app.root, { define, alias }), options);
  const environment = server.environments.rsc;
  const cache = await TransformCache.open(environment, {
    directory: app.cacheDirectory,
    key: cacheKey(options, []),
  });
  const outcomes = new Map<string, PrepareOutcome>();
  const codes = new Map<string, string>();
  async function visit(url: string): Promise<void> {
    const prepared = await cache.prepare(url);
    if (!prepared || outcomes.has(prepared.module.id!)) return;
    outcomes.set(prepared.module.id!, prepared.outcome);
    codes.set(prepared.module.id!, prepared.module.transformResult?.code ?? "");
    await Promise.all(
      (prepared.module.transformResult?.deps ?? [])
        .filter((dep) => dep.startsWith("/") && !dep.startsWith("/@id/"))
        .map(visit),
    );
  }
  try {
    await visit(idToUrl(path.join(app.root, entry), app.root));
  } finally {
    await cache.close();
    await server.close();
  }
  return {
    outcomes,
    codes,
    relative: (map = outcomes) =>
      Object.fromEntries(
        [...map]
          .filter(([id]) => id.startsWith(`${app.root}/`))
          .map(([id, outcome]) => [id.slice(app.root.length + 1), outcome]),
      ),
  };
}

// Restored entries are not rewritten, so unchanged mtimes show which entries were reused
function savedEntries(cacheDirectory: string) {
  const root = path.join(cacheDirectory, "rsc-testkit");
  const entries = new Map<string, number>();
  if (!fs.existsSync(root)) return entries;
  for (const project of fs.readdirSync(root)) {
    for (const file of fs.readdirSync(path.join(root, project))) {
      if (!file.endsWith(".json") || file.startsWith("_")) continue;
      const full = path.join(root, project, file);
      entries.set(full, fs.statSync(full).mtimeMs);
    }
  }
  return entries;
}

// Runs test/action.test.tsx in a separate Vitest process to exercise the disk cache across processes
export async function runVitest(cacheDirectory: string) {
  const child = spawn(
    process.execPath,
    [
      path.join(
        path.dirname(createRequire(import.meta.url).resolve("vitest/package.json")),
        "vitest.mjs",
      ),
      "run",
      "--config",
      path.join(here, "run/vitest.config.mts"),
    ],
    {
      cwd: packageRoot,
      env: {
        ...process.env,
        VITE_CONFIG_NATIVE_IGNORE_WARNING: "true",
        RSC_TESTKIT_CACHE_TEST_DIR: cacheDirectory,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
  child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  return { code, output, saved: savedEntries(cacheDirectory) };
}
