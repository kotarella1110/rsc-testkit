import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type PackageJson = {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
  devDependencies: Record<string, string>;
  peerDependencies: Record<string, string>;
};

export const repoRoot = path.resolve(import.meta.dirname, "../..");

export function packageDir(name: string) {
  return path.join(repoRoot, "packages", name);
}

export function createTempDir(prefix: string) {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `${prefix}-`)));
}

export function removeTempDir(dir: string) {
  if (!dir.startsWith(fs.realpathSync(os.tmpdir()))) throw new Error(`Refusing to remove ${dir}`);
  fs.rmSync(dir, { recursive: true, force: true });
}

// Temporary projects install outside the workspace, so they would not read the registry of the repository's .npmrc
export function copyRegistryConfig(root: string) {
  fs.copyFileSync(path.join(repoRoot, ".npmrc"), path.join(root, ".npmrc"));
}

// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- The type parameter names the type the caller expects from untyped data
export function readJson<T = PackageJson>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

export function writeJson(file: string, value: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

export function copyDir(
  from: string,
  to: string,
  filter: (source: string) => boolean = () => true,
) {
  fs.cpSync(from, to, {
    recursive: true,
    filter: (source) => !source.split(path.sep).includes("node_modules") && filter(source),
  });
}

// The version the workspace installed for a direct dependency of the package in fromDir.
// Read from node_modules rather than through require.resolve, which fails for packages that do not export package.json
export function installedVersion(name: string, fromDir: string) {
  return readJson(path.join(fromDir, "node_modules", name, "package.json")).version;
}

export function run(command: string, args: string[], options: SpawnSyncOptions = {}) {
  console.log(
    `\n$ ${command} ${args.join(" ")}${options.cwd ? `  (in ${String(options.cwd)})` : ""}`,
  );
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    ...options,
    env: { ...process.env, ...options.env },
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

export function runOrThrow(command: string, args: string[], options?: SpawnSyncOptions) {
  const status = run(command, args, options);
  if (status !== 0) throw new Error(`${command} ${args.join(" ")} exited with ${status}`);
}

export function printTable(rows: Record<string, string>[]) {
  const keys = Object.keys(rows[0]);
  const widths = keys.map((key) => Math.max(key.length, ...rows.map((row) => row[key].length)));
  const line = (cells: string[]) =>
    `| ${cells.map((cell, i) => cell.padEnd(widths[i])).join(" | ")} |`;
  console.log(line(keys));
  console.log(line(widths.map((width) => "-".repeat(width))));
  for (const row of rows) console.log(line(keys.map((key) => row[key])));
}
