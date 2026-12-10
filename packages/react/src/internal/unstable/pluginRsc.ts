import { upstreamMismatch } from "./upstreamMismatch.ts";

// Everything that relies on unexported conventions of @vitejs/plugin-rsc (virtual module ids, dev reference keys, runtime globals) lives here

const CLIENT_IN_SERVER_PACKAGE_PROXY =
  "/@id/__x00__virtual:vite-rsc/client-in-server-package-proxy/";
const CLIENT_PACKAGE_PROXY = "/@id/__x00__virtual:vite-rsc/client-package-proxy/";
const VIRTUAL_PREFIX = "/@id/__x00__virtual:vite-rsc/";

export const CLIENT_RUNTIME = "@vitejs/plugin-rsc/react/browser";

// Transforming these files writes into plugin-rsc's state or depends on other files.
// Restoring them from disk would skip that (Server Actions would not register, reference keys would change), so they are never saved
export const STATEFUL_TRANSFORM_MARKERS = [
  "use client",
  "use server",
  "import.meta.glob",
  "import.meta.viteRsc",
];

export function clientReferenceToSpecifier(id: string) {
  if (id.startsWith(CLIENT_IN_SERVER_PACKAGE_PROXY))
    return decodeURIComponent(id.slice(CLIENT_IN_SERVER_PACKAGE_PROXY.length));
  if (id.startsWith(CLIENT_PACKAGE_PROXY)) return id.slice(CLIENT_PACKAGE_PROXY.length);
  if (id.startsWith(VIRTUAL_PREFIX))
    throw upstreamMismatch(
      "@vitejs/plugin-rsc",
      "pluginRsc.ts",
      `the client reference key ${JSON.stringify(id)}`,
    );
  return id;
}

export function setEnvironmentRunnerImport(
  load: (environmentName: string, id: string) => Promise<unknown>,
) {
  // oxlint-disable-next-line no-underscore-dangle -- plugin-rsc reads this global name
  (globalThis as Record<string, unknown>).__VITE_ENVIRONMENT_RUNNER_IMPORT__ = load;
}
