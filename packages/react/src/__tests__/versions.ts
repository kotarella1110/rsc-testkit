import fs from "node:fs";
import path from "node:path";

const packageRoot = path.resolve(import.meta.dirname, "../..");

// Looked up through node_modules because some of these packages do not export package.json
export function packageDirOf(name: string) {
  for (let dir = packageRoot; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "node_modules", name);
    if (fs.existsSync(path.join(candidate, "package.json"))) return fs.realpathSync(candidate);
    if (path.dirname(dir) === dir) throw new Error(`Cannot find ${name} from ${packageRoot}`);
  }
}

function versionOf(name: string) {
  return (
    JSON.parse(fs.readFileSync(path.join(packageDirOf(name), "package.json"), "utf8")) as {
      version: string;
    }
  ).version;
}

export const versions = {
  vite: versionOf("vite"),
  vitest: versionOf("vitest"),
  pluginRsc: versionOf("@vitejs/plugin-rsc"),
  react: versionOf("react"),
};
