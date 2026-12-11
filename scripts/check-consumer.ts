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
  readJson,
  removeTempDir,
  run,
  runOrThrow,
  writeJson,
} from "./lib/tempProject.ts";

const USAGE = `Checks that the built declarations do not import next/dist, packs the packages, installs the tarballs
into a temporary project outside the workspace, and runs the tests that only use the public entry points against
the installed dist.

Usage: node scripts/check-consumer.ts [options]

  --skip-build                 use the dist that is already built
  --vite-plus <ver>            install into a project laid out the way vp migrate leaves it and run vp test
  --no-override                with --vite-plus, keep upstream vite instead of the vite-plus core build
  --vite-plus-vitest <ver>     with --vite-plus, install this vitest instead of the bundled one
  --app-plugin-rsc <ver>       also install @vitejs/plugin-rsc <ver> in the project, as a Vite RSC app would, next to
                               the copy the packages depend on
  --keep                       keep the temporary project
  --help                       show this message`;

const { values: args } = parseArgs({
  options: {
    keep: { type: "boolean" },
    "skip-build": { type: "boolean" },
    "vite-plus": { type: "string" },
    "vite-plus-vitest": { type: "string" },
    "app-plugin-rsc": { type: "string" },
    "no-override": { type: "boolean" },
    help: { type: "boolean" },
  },
});
if (args.help) {
  console.log(USAGE);
  process.exit(0);
}

type PackageName = "react" | "next";
type Tarballs = Record<PackageName, string>;
const PACKAGES: PackageName[] = ["react", "next"];

// Tests that only use the public entry points. The other tests import src/ and stay in the workspace
const PUBLIC_TESTS: Record<PackageName, string[]> = {
  react: [
    "src/index.test.tsx",
    "src/adapter.test.tsx",
    "src/internal/rsc/action.test.tsx",
    "src/internal/worker/boundary.test.tsx",
    "src/internal/worker/mocks.test.tsx",
    "src/internal/worker/mockOriginal.test.tsx",
    "src/internal/worker/noMock.test.tsx",
    "src/internal/worker/renderServer.test.tsx",
    "src/internal/worker/rerender.test.tsx",
    "src/internal/worker/serverRefs.test.tsx",
    "src/internal/worker/streaming.test.tsx",
    "src/internal/worker/unit.test.tsx",
    "src/internal/worker/unit.isolation.test.tsx",
    "src/internal/worker/unit.node-modules.test.tsx",
    "src/internal/unstable/pluginRsc.node-modules.test.tsx",
  ],
  next: [
    "src/cache.test.tsx",
    "src/components.test.tsx",
    "src/config.test.tsx",
    "src/navigations.test.tsx",
    "src/nextApis.test.tsx",
    "src/plugin.test.tsx",
    "src/publicApi.test.ts",
    "src/requests.test.tsx",
    "src/metadata.test.tsx",
    "src/route.test.tsx",
    "src/routeRequest.types.test.ts",
    "src/server.test.tsx",
    "src/useCache.cache-components.test.tsx",
    "src/useCacheSerialization.cache-components.test.tsx",
    "src/historySync.test.tsx",
  ],
};
// The vitest project configs that only load the public tests
const PROJECT_CONFIGS: Record<PackageName, string[]> = {
  react: [
    "src/__tests__/vitest.config.mts",
    "src/__tests__/vitest.isolation.config.mts",
    "src/__tests__/vitest.node-modules.config.mts",
  ],
  next: ["vitest.config.mts"],
};
const TEST_SUPPORT = /(^|\/)__(tests|fixtures)__(\/|$)/;

// A relative import that leaves the test helpers and fixtures reaches the sources of the package
function importedSources(file: string, packageRoot: string) {
  const source = fs.readFileSync(file, "utf8");
  return [...source.matchAll(/["'](\.\.?\/[^"']+)["']/g)]
    .map((match) => path.relative(packageRoot, path.resolve(path.dirname(file), match[1])))
    .filter((target) => target.startsWith("src/") && !TEST_SUPPORT.test(target));
}

function copyPublicTests(name: PackageName, target: string) {
  const root = packageDir(name);
  copyDir(path.join(root, "src/__tests__"), path.join(target, "src/__tests__"));
  for (const test of PUBLIC_TESTS[name]) {
    const file = path.join(root, test);
    const sources = importedSources(file, root);
    if (sources.length > 0)
      throw new Error(`${test} imports ${sources.join(", ")}, not only the public API`);
    copyDir(file, path.join(target, test));
    const fixtures = path.join(path.dirname(file), "__fixtures__");
    if (fs.existsSync(fixtures))
      copyDir(fixtures, path.join(target, path.dirname(test), "__fixtures__"));
  }
}

function rewriteConfig(file: string, replacements: [from: string, to: string][]) {
  let source = fs.readFileSync(file, "utf8");
  for (const [from, to] of replacements) source = source.replaceAll(from, to);
  const leftover = /from\s+["'](\.\.\/(?!__tests__)[^"']*|[./]*src\/(?!__tests__)[^"']*)["']/.exec(
    source,
  );
  if (leftover) throw new Error(`${file} still imports ${leftover[0]}`);
  fs.writeFileSync(file, source);
}

const SHARED_CONFIG = `import path from "node:path";
import react from "@vitejs/plugin-react";
import type { ViteUserConfig } from "vitest/config";

export const packageRoot = path.resolve(import.meta.dirname, "../..");

export const sharedConfig = {
  root: packageRoot,
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: [path.join(import.meta.dirname, "setup.ts")],
  },
} satisfies ViteUserConfig;
`;

function createConsumer(root: string, tarballs: Tarballs) {
  const reactDir = packageDir("react");
  const devDependencies = Object.fromEntries(
    Object.keys(readJson(path.join(reactDir, "package.json")).devDependencies)
      .filter((name) => !name.startsWith("@rsc-testkit/"))
      .map((name) => [name, installedVersion(name, reactDir)]),
  );
  writeJson(path.join(root, "package.json"), {
    name: "rsc-testkit-consumer",
    private: true,
    type: "module",
    devDependencies: {
      ...devDependencies,
      ...(args["app-plugin-rsc"] ? { "@vitejs/plugin-rsc": args["app-plugin-rsc"] } : {}),
      "@rsc-testkit/react": `file:${tarballs.react}`,
      "@rsc-testkit/next": `file:${tarballs.next}`,
    },
  });
  fs.writeFileSync(path.join(root, "pnpm-workspace.yaml"), "allowBuilds: {}\n");
  copyRegistryConfig(root);

  for (const name of PACKAGES) {
    copyPublicTests(name, path.join(root, name));
    fs.writeFileSync(path.join(root, name, "src/__tests__/sharedConfig.ts"), SHARED_CONFIG);
    if (name === "next")
      fs.copyFileSync(
        path.join(packageDir("next"), "vitest.config.mts"),
        path.join(root, "next/vitest.config.mts"),
      );
    for (const config of PROJECT_CONFIGS[name])
      rewriteConfig(path.join(root, name, config), [
        ['"../plugin.ts"', '"@rsc-testkit/react/plugin"'],
        ['"../react/src/plugin.ts"', '"@rsc-testkit/react/plugin"'],
        ['"./src/plugin.ts"', '"@rsc-testkit/next/plugin"'],
      ]);
  }

  const projects = PACKAGES.flatMap((name) =>
    PROJECT_CONFIGS[name].map((config) => `./${name}/${config}`),
  );
  fs.writeFileSync(
    path.join(root, "vitest.config.mts"),
    `import { defineConfig } from "vitest/config";

export default defineConfig({ test: { projects: ${JSON.stringify(projects)} } });
`,
  );
}

// A project laid out the way vp migrate leaves it: vite-plus, vite aliased to its core build for every
// dependency, the vitest version vite-plus bundles, a vite.config.ts from vite-plus and tests importing vite-plus/test.
// --no-override and --vite-plus-vitest show what happens when those are not aligned
function createVitePlusConsumer(root: string, tarballs: Tarballs, version: string) {
  const reactDir = packageDir("react");
  const bundled = JSON.parse(
    execFileSync("npm", ["view", `vite-plus@${version}`, "dependencies", "--json"], {
      encoding: "utf8",
    }),
  ) as Record<string, string>;
  const names = [
    "@testing-library/dom",
    "@testing-library/jest-dom",
    "@testing-library/react",
    "@testing-library/user-event",
    "@vitejs/plugin-react",
    "jsdom",
    "react",
    "react-dom",
    "react-intersection-observer",
    "server-only",
  ];
  writeJson(path.join(root, "package.json"), {
    name: "rsc-testkit-vite-plus-consumer",
    private: true,
    type: "module",
    devDependencies: {
      ...Object.fromEntries(names.map((name) => [name, installedVersion(name, reactDir)])),
      "vite-plus": version,
      vite: args["no-override"] ? installedVersion("vite", reactDir) : bundled.vite,
      vitest: args["vite-plus-vitest"] ?? bundled.vitest,
      "@rsc-testkit/react": `file:${tarballs.react}`,
    },
  });
  fs.writeFileSync(
    path.join(root, "pnpm-workspace.yaml"),
    args["no-override"]
      ? "allowBuilds: {}\n"
      : `allowBuilds: {}\noverrides:\n  "vite@*": ${JSON.stringify(bundled.vite)}\npeerDependencyRules:\n  allowAny: [vite]\n`,
  );
  copyRegistryConfig(root);
  copyPublicTests("react", root);
  for (const test of PUBLIC_TESTS.react) {
    const full = path.join(root, test);
    fs.writeFileSync(
      full,
      fs.readFileSync(full, "utf8").replaceAll('from "vitest"', 'from "vite-plus/test"'),
    );
  }
  fs.writeFileSync(
    path.join(root, "vite.config.ts"),
    `import react from "@vitejs/plugin-react";
import { rscTestkit } from "@rsc-testkit/react/plugin";
import { defineConfig } from "vite-plus";
import { testAdapter } from "./src/__tests__/adapter/index.ts";

export default defineConfig({
  plugins: [react(), rscTestkit({ server: { setupFiles: ["src/__tests__/rscSetup.ts"] }, adapters: [testAdapter()] })],
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.test.tsx"],
    exclude: ["**/node_modules/**", "src/**/*.{isolation,node-modules}.test.tsx"],
    setupFiles: ["src/__tests__/setup.ts"],
  },
});
`,
  );
}

function pack(name: PackageName, destination: string) {
  runOrThrow("pnpm", ["pack", "--pack-destination", destination], { cwd: packageDir(name) });
  const { version } = readJson(path.join(packageDir(name), "package.json"));
  return path.join(destination, `rsc-testkit-${name}-${version}.tgz`);
}

// next/dist is not an API of Next.js, so a published declaration importing it breaks type checks with skipLibCheck: false
// once Next.js moves the file
function assertNoNextDistInDeclarations(name: PackageName) {
  const dist = path.join(packageDir(name), "dist");
  const references = fs
    .readdirSync(dist, { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith(".d.ts"))
    .flatMap((file) =>
      fs
        .readFileSync(path.join(dist, file), "utf8")
        .split("\n")
        .flatMap((text, index) =>
          /\bnext\/dist\b/.test(text) ? [`dist/${file}:${index + 1} ${text.trim()}`] : [],
        ),
    );
  if (references.length > 0)
    throw new Error(
      `The declarations of @rsc-testkit/${name} reference next/dist:\n${references.join("\n")}`,
    );
}

if (!args["skip-build"]) runOrThrow("pnpm", ["-r", "build"]);
for (const name of PACKAGES) assertNoNextDistInDeclarations(name);
const root = createTempDir("rsc-testkit-consumer");
console.log(`Consumer project: ${root}`);
let status = 1;
try {
  const tarballDir = path.join(root, ".tarballs");
  fs.mkdirSync(tarballDir);
  const tarballs: Tarballs = { react: pack("react", tarballDir), next: pack("next", tarballDir) };
  if (args["vite-plus"]) createVitePlusConsumer(root, tarballs, args["vite-plus"]);
  else createConsumer(root, tarballs);
  runOrThrow("pnpm", ["install", "--ignore-workspace", "--no-frozen-lockfile"], { cwd: root });
  const ownCopies = new Set<string>();
  for (const name of args["vite-plus"] ? ["react"] : PACKAGES) {
    const installed = fs.realpathSync(path.join(root, "node_modules/@rsc-testkit", name));
    if (!installed.includes(`${path.sep}node_modules${path.sep}`))
      throw new Error(`@rsc-testkit/${name} is not installed from the tarball: ${installed}`);
    ownCopies.add(fs.realpathSync(path.join(installed, "../../@vitejs/plugin-rsc")));
  }
  // The packages must share one copy of plugin-rsc, and with --app-plugin-rsc it must not be the project's
  if (ownCopies.size !== 1)
    throw new Error(
      `The packages depend on different copies of plugin-rsc: ${[...ownCopies].join(", ")}`,
    );
  if (args["app-plugin-rsc"]) {
    const appCopy = path.join(root, "node_modules/@vitejs/plugin-rsc");
    const appVersion = installedVersion("@vitejs/plugin-rsc", root);
    if (ownCopies.has(fs.realpathSync(appCopy)) || appVersion !== args["app-plugin-rsc"])
      throw new Error(`The project does not have its own plugin-rsc ${args["app-plugin-rsc"]}`);
    console.log(`plugin-rsc: ${appVersion} for the project, ${[...ownCopies][0]} for rsc-testkit`);
  }
  status = run("pnpm", ["exec", ...(args["vite-plus"] ? ["vp", "test"] : ["vitest"]), "run"], {
    cwd: root,
    env: { VITE_CONFIG_NATIVE_IGNORE_WARNING: "true" },
  });
} finally {
  if (status === 0 && !args.keep) removeTempDir(root);
  else console.log(`Kept ${root}`);
}
process.exitCode = status;
