import { randomBytes } from "node:crypto";
import type { NextTestConfig } from "./config.ts";
import { globalKey, PACKAGE_NAME } from "./constants.ts";
import type { RequestConfig } from "./internals/server/requestScope.ts";

type RuntimeConfig = NextTestConfig & Pick<RequestConfig, "previewProps">;

// Received on the test side (clientSetup) and read on the rsc side (serverSetup). They are evaluated as separate modules, so it lives on globalThis
const g = globalThis as { [key: symbol]: RuntimeConfig | undefined };
const KEY = globalKey("config");

// Keys that check the draftMode() cookie, created per process as next start does
function random() {
  return randomBytes(32).toString("hex");
}

function createPreviewProps() {
  return {
    previewModeId: random(),
    previewModeSigningKey: random(),
    previewModeEncryptionKey: random(),
  };
}

export function applyNextConfig(config: NextTestConfig) {
  for (const [key, value] of Object.entries(config.env)) {
    if (value === null) delete process.env[key];
    else process.env[key] = value;
  }
  g[KEY] = {
    ...config,
    previewProps: g[KEY]?.previewProps ?? createPreviewProps(),
  };
}

export function getNextConfig(): RuntimeConfig {
  const config = g[KEY];
  if (!config)
    throw new Error(
      `[${PACKAGE_NAME}] The next.config was not provided to this worker. Pass nextAdapter() to the adapters of rscTestkit().`,
    );
  return config;
}
