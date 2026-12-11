import fs from "node:fs";
import path from "node:path";

const packageRoot = path.resolve(import.meta.dirname, "../..");

// Looked up through node_modules because some of these packages do not export package.json
export function packageDirOf(name: string, from = packageRoot) {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "node_modules", name);
    if (fs.existsSync(path.join(candidate, "package.json"))) return fs.realpathSync(candidate);
    if (path.dirname(dir) === dir) throw new Error(`Cannot find ${name} from ${from}`);
  }
}

// plugin-rsc is a dependency of @rsc-testkit/react, so where the package is installed it sits next to it, apart from
// any copy the project has. In this repository the package is the root itself
export function pluginRscDir() {
  let installed: string;
  try {
    installed = packageDirOf("@rsc-testkit/react");
  } catch {
    return packageDirOf("@vitejs/plugin-rsc");
  }
  return packageDirOf("@vitejs/plugin-rsc", installed);
}

function versionOf(name: string, dir = packageDirOf(name)) {
  return (
    JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")) as {
      version: string;
    }
  ).version;
}

export const versions = {
  vite: versionOf("vite"),
  vitest: versionOf("vitest"),
  pluginRsc: versionOf("@vitejs/plugin-rsc", pluginRscDir()),
  react: versionOf("react"),
};
