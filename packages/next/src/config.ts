import type { Plugin } from "vite";
import { FS_NAME } from "./constants.ts";
import { loadNextConfig, nextDefineEnv } from "./internals/main/loadConfig.ts";

// The process.env.* values the Next.js bundler inlines that are equal on the test side and the rsc side and do not depend on the dev server or the bundler.
// Taking all of them would turn on branches that expect Turbopack or the dev server (HMR, devtools)
export const DEFINE_ENV_KEYS = [
  "__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS",
  "__NEXT_CACHE_COMPONENTS",
  "__NEXT_USE_CACHE",
  "__NEXT_BASE_PATH",
  "__NEXT_ROUTER_BASEPATH",
  "__NEXT_TRAILING_SLASH",
  "__NEXT_ASSET_PREFIX",
  "__NEXT_CONFIG_OUTPUT",
  "__NEXT_USE_OFFLINE",
  "__NEXT_LINK_NO_TOUCH_START",
  "__NEXT_DYNAMIC_ON_HOVER",
  "__NEXT_SCRIPT_WORKERS",
  "__NEXT_CROSS_ORIGIN",
];

export type ImageConfig = Record<string, unknown>;

// Read in the main process and passed to workers. next.config itself contains functions and cannot be passed, so only the used values are
export interface NextTestConfig {
  // Keys with a null value are replaced with falsy values by the Next.js bundler, so they are removed from process.env
  env: Record<string, string | null>;
  cacheLifeProfiles: Record<string, unknown>;
  authInterrupts: boolean;
  images: ImageConfig;
}

export const CONFIG_KEY = `${FS_NAME}:config`;

function toEnvValue(value: unknown) {
  if (value === undefined || value === false || value === "") return null;
  return typeof value === "string" ? value : JSON.stringify(value);
}

// Environment variables read by next.config come from the test env here, before any worker starts
async function withEnv<T>(env: Record<string, string>, run: () => Promise<T>) {
  const saved = Object.keys(env).map((key) => [key, process.env[key]] as const);
  Object.assign(process.env, env);
  try {
    return await run();
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

async function load(dir: string, env: Record<string, string>): Promise<NextTestConfig> {
  const config = await withEnv(env, () => loadNextConfig(dir));
  const defined = nextDefineEnv(config, dir);
  const keys = [...DEFINE_ENV_KEYS, ...Object.keys(config.env ?? {})];
  return {
    env: Object.fromEntries(keys.map((key) => [key, toEnvValue(defined[key])])),
    cacheLifeProfiles: config.cacheLife ?? {},
    authInterrupts: !!config.experimental?.authInterrupts,
    // oxlint-disable-next-line no-underscore-dangle -- Next.js reads this process.env key
    images: defined.__NEXT_IMAGE_OPTS as ImageConfig,
  };
}

const loading = new Map<string, Promise<NextTestConfig>>();

function loadOnce(dir: string, env: Record<string, string>) {
  const key = JSON.stringify([dir, env]);
  let loaded = loading.get(key);
  if (!loaded) {
    loaded = load(dir, env);
    loading.set(key, loaded);
  }
  return loaded;
}

export function provideNextConfig(dir: string | undefined): Plugin {
  return {
    name: `${FS_NAME}:config`,
    async configureVitest({ project }) {
      const config = await loadOnce(
        dir ?? project.config.root,
        (project.config.env ?? {}) as Record<string, string>,
      );
      project.provide(CONFIG_KEY as never, config as never);
    },
  };
}
