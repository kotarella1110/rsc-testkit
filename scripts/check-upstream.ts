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
// plugin-rsc is a dependency pinned by the packages, not a peer. The react-server-dom it bundles sets the lowest React
// that works, so --min checks react and react-dom too
const SWAPPED_BY_MIN = ["vite", "vitest", "react", "react-dom"];
const REPORTED = [...SWAPPED, "react", "react-dom"];
const USAGE = `Runs the tests of @rsc-testkit/react in a temporary project with other versions of vite, vitest and
@vitejs/plugin-rsc. Every other dependency stays at the version the workspace installed.

With --next, also runs the tests of @rsc-testkit/next and examples/next in a temporary copy of the workspace, with
that next and the other versions chosen here set in its catalog, or in the dependencies of the packages that pin them.

Usage: node scripts/check-upstream.ts [options]

  --latest              the latest published versions
  --min                 the lowest vite, vitest, react and react-dom the peer dependencies allow
  --set <pkg>@<ver>     a specific version (repeatable), such as a newer @vitejs/plugin-rsc than the pinned one
  --vite-plus <ver>     vite from @voidzero-dev/vite-plus-core and vitest as bundled by vite-plus <ver>
  --next <ver>          next: min or max of the peer range, latest, or the highest version matching <ver>
  --keep                keep the temporary projects
  --help                show this message`;

const { values: args } = parseArgs({
  options: {
    latest: { type: "boolean" },
    min: { type: "boolean" },
    set: { type: "string", multiple: true },
    "vite-plus": { type: "string" },
    next: { type: "string" },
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

// The published versions matching the range (or dist-tag), lowest first, read from the registry
function releasesOf(name: string, range: string) {
  const versions = npmView<string | string[] | undefined>(`${name}@${range}`, "version") ?? [];
  const list = (Array.isArray(versions) ? versions : [versions]).filter(
    (version) => !version.includes("-"),
  );
  if (list.length === 0) throw new Error(`No published version of ${name} matches ${range}`);
  return list;
}

function minimumOf(name: string, range: string) {
  return releasesOf(name, range)[0];
}

function maximumOf(name: string, range: string) {
  return releasesOf(name, range).at(-1)!;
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
  for (const name of SWAPPED_BY_MIN)
    overrides[name] = minimumOf(name, manifest.peerDependencies[name]);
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
if (Object.keys(overrides).length === 0 && !args.next)
  throw new Error("Pass --latest, --min, --vite-plus <ver>, --set <pkg>@<ver> or --next <ver>");

function nextVersion(spec: string) {
  const range = readJson(path.join(packageDir("next"), "package.json")).peerDependencies.next;
  if (spec === "min") return minimumOf("next", range);
  if (spec === "max") return maximumOf("next", range);
  return maximumOf("next", spec);
}

function checkReact() {
  const devDependencies = Object.fromEntries(
    Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })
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
      REPORTED.map((name) => ({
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
  return status;
}

// Excluded from the copy of the workspace: installs, build output, caches and the git directory
const NOT_COPIED = new Set([".git", "node_modules", "dist", "coverage", ".vitest", ".next"]);

function setCatalog(workspace: string, name: string, version: string) {
  const entry = new RegExp(`^(  "?${name.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}"?:) .*$`, "m");
  if (!entry.test(workspace))
    throw new Error(`${name} is not in the catalog of pnpm-workspace.yaml`);
  return workspace.replace(entry, `$1 ${JSON.stringify(version)}`);
}

// Sets the version in the packages that pin the dependency themselves instead of taking it from the catalog
function pinDependency(root: string, name: string, version: string) {
  let pinned = false;
  for (const dir of ["packages/react", "packages/next"]) {
    const file = path.join(root, dir, "package.json");
    const manifest = readJson(file);
    if (!manifest.dependencies?.[name]) continue;
    manifest.dependencies[name] = version;
    writeJson(file, manifest);
    pinned = true;
  }
  return pinned;
}

// @rsc-testkit/next and examples/next depend on the workspace packages, so they run in a copy of the workspace
function checkNext(next: string) {
  const root = createTempDir("rsc-testkit-upstream-next");
  console.log(`Upstream workspace: ${root}`);
  let status = 1;
  try {
    copyDir(repoRoot, root, (source) => !NOT_COPIED.has(path.basename(source)));
    const workspaceFile = path.join(root, "pnpm-workspace.yaml");
    let workspace = fs.readFileSync(workspaceFile, "utf8");
    for (const [name, version] of Object.entries({ ...overrides, next })) {
      const pinned = pinDependency(root, name, version);
      if (!pinned || workspace.includes(`  ${name}:`) || workspace.includes(`  "${name}":`))
        workspace = setCatalog(workspace, name, version);
    }
    fs.writeFileSync(workspaceFile, workspace);
    // The prepare script sets up git hooks and generates the types of examples/next, which the tests do not need
    runOrThrow("pnpm", ["install", "--no-frozen-lockfile", "--ignore-scripts"], { cwd: root });
    runOrThrow("pnpm", ["build"], { cwd: root });
    const env = { VITE_CONFIG_NATIVE_IGNORE_WARNING: "true" };
    const results = ["packages/next", "examples/next"].map((dir) => ({
      dir,
      status: run("pnpm", ["exec", "vitest", "run"], { cwd: path.join(root, dir), env }),
    }));
    status = results.some((result) => result.status !== 0) ? 1 : 0;
    console.log();
    const nextPackage = path.join(root, "packages/next");
    printTable(
      ["next", ...REPORTED].map((name) => ({
        package: name,
        requested: name === "next" ? next : (overrides[name] ?? "workspace"),
        installed: installedVersion(name, nextPackage),
      })),
    );
    for (const result of results)
      console.log(`${result.dir}: ${result.status === 0 ? "passed" : "failed"}`);
    console.log(`\nResult: ${status === 0 ? "passed" : "failed"}`);
  } finally {
    if (status === 0 && !args.keep) removeTempDir(root);
    else console.log(`Kept ${root}`);
  }
  return status;
}

const statuses: number[] = [];
if (Object.keys(overrides).length > 0) statuses.push(checkReact());
if (args.next) statuses.push(checkNext(nextVersion(args.next)));
const status = statuses.some((value) => value !== 0) ? 1 : 0;
process.exitCode = status;
