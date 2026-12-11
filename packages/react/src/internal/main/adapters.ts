import path from "node:path";
import { PACKAGE_NAME } from "../shared/constants.ts";
import type { RscAdapter } from "../shared/types.ts";

// A relative path would resolve against the config file, the root or the worker depending on who reads it
function assertAbsolute(adapter: RscAdapter, key: string, file: string) {
  if (!path.isAbsolute(file))
    throw new Error(
      `[${PACKAGE_NAME}] The ${key} path of the "${adapter.name}" adapter must be absolute, but got "${file}". Build it with path.join(import.meta.dirname, ...).`,
    );
}

export function combineAdapters(adapters: RscAdapter[]) {
  for (const adapter of adapters) {
    if (adapter.server?.setup) assertAbsolute(adapter, "server.setup", adapter.server.setup);
    if (adapter.client?.setup) assertAbsolute(adapter, "client.setup", adapter.client.setup);
    for (const [specifier, file] of Object.entries(adapter.server?.modules ?? {}))
      assertAbsolute(adapter, `server.modules["${specifier}"]`, file);
  }
  return {
    serverModules: Object.assign(
      {},
      ...adapters.map((adapter) => adapter.server?.modules ?? {}),
    ) as Record<string, string>,
    serverSetups: adapters.flatMap((adapter) => adapter.server?.setup ?? []),
    clientSetups: adapters.flatMap((adapter) => adapter.client?.setup ?? []),
    clientPlugins: () => adapters.flatMap((adapter) => adapter.client?.plugins?.() ?? []),
    serverPlugins: () => adapters.flatMap((adapter) => adapter.server?.plugins?.() ?? []),
    lazyBarrel: adapters.some((adapter) => adapter.server?.lazyBarrel === true),
  };
}
