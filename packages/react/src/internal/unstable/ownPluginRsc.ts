import { createRequire } from "node:module";
import type { Alias, Plugin } from "vite";
import { PLUGIN_NAME, RSC_ENTRY } from "../shared/constants.ts";

const PLUGIN_RSC = "@vitejs/plugin-rsc";

function isPluginRsc(specifier: string) {
  return specifier === PLUGIN_RSC || specifier.startsWith(`${PLUGIN_RSC}/`);
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
}

// The project may install another version of plugin-rsc for its app. Its runtime would not share state with the copy
// that runs the rsc server and the worker (setRequireModule, setServerCallback), so every import of plugin-rsc is
// resolved from a file of this package instead of from the importer
export function ownPluginRsc(): Plugin {
  return {
    name: `${PLUGIN_NAME}:own-plugin-rsc`,
    enforce: "pre",
    resolveId: {
      order: "pre",
      handler(source, _importer, options) {
        if (!isPluginRsc(source)) return null;
        return this.resolve(source, RSC_ENTRY, { ...options, skipSelf: true });
      },
    },
  };
}

// plugin-rsc pre-bundles its vendored react-server-dom through optimizeDeps.include. The optimizer resolves those
// entries from the root with only the alias and resolve plugins, so resolveId above does not reach them; exact aliases do.
// The optimized module keeps the bare specifier as its key, which the imports resolved above then find
export function ownPluginRscOnServer(): Plugin {
  const require = createRequire(RSC_ENTRY);
  return {
    ...ownPluginRsc(),
    config: {
      order: "post",
      handler(config) {
        const include = config.environments?.rsc?.optimizeDeps?.include ?? [];
        const alias: Alias[] = include.filter(isPluginRsc).map((specifier) => ({
          find: new RegExp(`^${escapeRegExp(specifier)}$`),
          replacement: require.resolve(specifier),
        }));
        return alias.length > 0 ? { resolve: { alias } } : null;
      },
    },
  };
}
