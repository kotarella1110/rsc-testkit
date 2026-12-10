import { getPluginApi } from "@vitejs/plugin-rsc";
import type { ResolvedConfig } from "vite";
import { PACKAGE_NAME } from "../shared/constants.ts";
import { upstreamMismatch } from "./upstreamMismatch.ts";

// Everything that reads the plugin manager of @vitejs/plugin-rsc, its internal state, lives here.
// Kept apart from pluginRsc.ts, which the test workers load, so that they do not load the Vite plugin

// Read through a loose shape: serverReferences arrived in 0.5.31 and is not part of the plugin's API, so a version that
// renamed it would otherwise fail with a TypeError that does not point here
type ServerReferences = {
  resolve?: (file: string, environment: string) => { referenceKey?: unknown } | undefined;
};

// The same key plugin-rsc gives the Server Action when the rsc side transforms the file
export function serverReferenceKey(config: ResolvedConfig, file: string) {
  const api = getPluginApi(config);
  if (!api) throw new Error(`[${PACKAGE_NAME}] @vitejs/plugin-rsc is missing from the rsc server.`);
  const references = (api.manager as { serverReferences?: ServerReferences }).serverReferences;
  const key = references?.resolve?.(file, "rsc")?.referenceKey;
  if (typeof key !== "string")
    throw upstreamMismatch(
      "@vitejs/plugin-rsc",
      "pluginRscManager.ts",
      "the Server Action reference keys (manager.serverReferences.resolve)",
    );
  return key;
}
