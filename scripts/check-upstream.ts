import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import {
  copyDir,
  copyRegistryConfig,
  createTempDir,
  installedVersion,
  packageDir,
  printTable,
  readJson,
  removeTempDir,
  repoRoot,
  run,
  runOrThrow,
  writeJson,
} from "./lib/tempProject.ts";

const SWAPPED = ["vite", "vitest", "@vitejs/plugin-rsc"];
const USAGE = `Runs the tests of @rsc-testkit/react in a temporary project with other versions of vite, vitest and
@vitejs/plugin-rsc. Every other dependency stays at the version the workspace installed.

Usage: node scripts/check-upstream.ts [options]

  --latest              the latest published versions
  --min                 the lowest versions the peer dependencies allow
  --set <pkg>@<ver>     a specific version (repeatable)
  --vite-plus <ver>     vite from @voidzero-dev/vite-plus-core and vitest as bundled by vite-plus <ver>
  --keep                keep the temporary project
  --help                show this message`;

const { values: args } = parseArgs({
  options: {
    latest: { type: "boolean" },
    min: { type: "boolean" },
    set: { type: "string", multiple: true },
    "vite-plus": { type: "string" },
    keep: { type: "boolean" },
    help: { type: "boolean" },
  },
});
if (args.help) {
  console.log(USAGE);
  process.exit(0);
}

// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- The type parameter names the type the caller expects from untyped data
function npmView<T>(spec: string, field: string): T {
  const output = execFileSync("npm", ["view", spec, field, "--json"], { encoding: "utf8" }).trim();
  return (output ? JSON.parse(output) : undefined) as T;
}

// The lowest published version matching the range, read from the registry
function minimumOf(name: string, range: string) {
  const versions = npmView<string | string[]>(`${name}@${range}`, "version");
  const list = (Array.isArray(versions) ? versions : [versions]).filter(
    (version) => !version.includes("-"),
  );
  if (list.length === 0) throw new Error(`No published version of ${name} matches ${range}`);
  return list[0];
}

function splitSpec(spec: string): [name: string, version: string] {
  const at = spec.lastIndexOf("@");
  if (at <= 0) throw new Error(`--set needs <pkg>@<version>, got ${spec}`);
  return [spec.slice(0, at), spec.slice(at + 1)];
}

const react = packageDir("react");
const manifest = readJson(path.join(react, "package.json"));
const overrides: Record<string, string> = {};
if (args.latest)
  for (const name of SWAPPED) overrides[name] = npmView<string>(`${name}@latest`, "version");
if (args.min)
  for (const name of SWAPPED) overrides[name] = minimumOf(name, manifest.peerDependencies[name]);
if (args["vite-plus"]) {
  const vitePlus = npmView<string>(`vite-plus@${args["vite-plus"]}`, "version");
  const dependencies = npmView<Record<string, string>>(`vite-plus@${vitePlus}`, "dependencies");
  overrides.vite = dependencies.vite;
  overrides.vitest = dependencies.vitest;
  console.log(`vite-plus ${vitePlus}: vite ${dependencies.vite}, vitest ${dependencies.vitest}`);
}
for (const spec of args.set ?? []) {
  const [name, version] = splitSpec(spec);
  overrides[name] = version;
}
if (Object.keys(overrides).length === 0)
  throw new Error("Pass --latest, --min, --vite-plus <ver> or --set <pkg>@<ver>");

const devDependencies = Object.fromEntries(
  Object.keys(manifest.devDependencies)
    .filter((name) => !name.startsWith("@rsc-testkit/"))
    .map((name) => [name, installedVersion(name, react)]),
);
// src/messages.test.ts parses the sources with TypeScript, installed at the workspace root
devDependencies.typescript = installedVersion("typescript", repoRoot);
Object.assign(devDependencies, overrides);

const root = createTempDir("rsc-testkit-upstream");
console.log(`Upstream project: ${root}`);
let status = 1;
try {
  for (const entry of ["src", "vitest.config.mts", "package.json", "LICENSE"])
    copyDir(path.join(react, entry), path.join(root, entry));
  writeJson(path.join(root, "package.json"), {
    name: manifest.name,
    version: manifest.version,
    private: true,
    type: "module",
    devDependencies,
  });
  fs.writeFileSync(path.join(root, "pnpm-workspace.yaml"), "allowBuilds: {}\n");
  copyRegistryConfig(root);
  runOrThrow("pnpm", ["install", "--ignore-workspace", "--no-frozen-lockfile"], { cwd: root });
  status = run("pnpm", ["exec", "vitest", "run"], {
    cwd: root,
    env: { VITE_CONFIG_NATIVE_IGNORE_WARNING: "true" },
  });
  console.log();
  printTable(
    [...SWAPPED, "react"].map((name) => ({
      package: name,
      requested: devDependencies[name],
      installed: installedVersion(name, root),
    })),
  );
  console.log(`\nResult: ${status === 0 ? "passed" : "failed"}`);
} finally {
  if (status === 0 && !args.keep) removeTempDir(root);
  else console.log(`Kept ${root}`);
}
process.exitCode = status;
