import fs from "node:fs";
import path from "node:path";

export function* ancestors(dir: string) {
  while (true) {
    yield dir;
    const parent = path.dirname(dir);
    if (parent === dir) return;
    dir = parent;
  }
}

function readVersion(file: string) {
  return (JSON.parse(fs.readFileSync(file, "utf8")) as { version?: string }).version ?? null;
}

export function packageVersion(require: NodeJS.Require, name: string) {
  // package.json of an aliased install (vite as @voidzero-dev/vite-plus-core) carries another name, so take it as is
  try {
    return readVersion(require.resolve(`${name}/package.json`));
  } catch {
    // Not every package exports package.json
  }
  let entry: string;
  try {
    entry = require.resolve(name);
  } catch {
    return null;
  }
  for (const dir of ancestors(path.dirname(entry))) {
    const file = path.join(dir, "package.json");
    if (!fs.existsSync(file)) continue;
    const json = JSON.parse(fs.readFileSync(file, "utf8")) as { name?: string; version?: string };
    if (json.name === name) return json.version ?? null;
  }
  return null;
}
