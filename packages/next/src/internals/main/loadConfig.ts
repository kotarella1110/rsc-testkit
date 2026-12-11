import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

type LoadedNextConfig = {
  env?: Record<string, string>;
  cacheComponents?: boolean;
  cacheLife?: Record<string, unknown>;
  experimental?: { authInterrupts?: boolean };
  distDir: string;
};

// Read next.config in the test phase (PHASE_TEST), as next/jest does
export async function loadNextConfig(dir: string): Promise<LoadedNextConfig> {
  const loadConfig = require("next/dist/server/config").default as (
    phase: string,
    dir: string,
  ) => Promise<LoadedNextConfig>;
  const { PHASE_TEST } = require("next/dist/shared/lib/constants") as {
    PHASE_TEST: string;
  };
  return loadConfig(PHASE_TEST, dir);
}

function defineEnvFor(config: LoadedNextConfig, dir: string, side: "client" | "server") {
  const { getDefineEnv } = require("next/dist/build/define-env") as {
    getDefineEnv: (options: object) => Record<string, string | undefined>;
  };
  return getDefineEnv({
    isTurbopack: true,
    config,
    dev: true,
    distDir: config.distDir,
    projectPath: dir,
    isClient: side === "client",
    isNodeServer: side === "server",
    isEdgeServer: false,
    hasRewrites: false,
    omitNonDeterministic: false,
  });
}

// Values the Next.js bundler puts into process.env.<key>. Keys whose value differs between the test side (client) and the rsc side (server) become undefined
export function nextDefineEnv(config: LoadedNextConfig, dir: string): Record<string, unknown> {
  const client = defineEnvFor(config, dir, "client");
  const server = defineEnvFor(config, dir, "server");
  const env: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(client)) {
    if (!key.startsWith("process.env.") || value !== server[key]) continue;
    env[key.slice("process.env.".length)] = value === undefined ? undefined : JSON.parse(value);
  }
  return env;
}
