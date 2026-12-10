import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { readJson, repoRoot } from "./lib/tempProject.ts";

const { values: args } = parseArgs({ options: { fix: { type: "boolean" } } });

const REGISTRY = "https://npm.flatt.tech/";
const INSTALL_SCRIPTS = ["preinstall", "install", "postinstall", "prepare", "prepack", "postpack"];
const problems: string[] = [];

// The lockfile omits tarball URLs of the configured registry. A recorded URL elsewhere is fetched from that host,
// bypassing Takumi Guard, and git or URL resolutions skip the registry altogether
const lockfilePath = path.join(repoRoot, "pnpm-lock.yaml");
let lockfile = fs.readFileSync(lockfilePath, "utf8");
// Takumi Guard answers with tarball URLs on registry.npmjs.org, and pnpm records a few of them (client-only, for one).
// Dropping a URL in the standard layout makes pnpm fetch the tarball through the configured registry again
if (args.fix) {
  lockfile = lockfile.replace(
    /, tarball: https:\/\/registry\.npmjs\.org\/((?:@[^/]+\/)?[^/]+)\/-\/[^/}]+\.tgz\}/g,
    "}",
  );
  fs.writeFileSync(lockfilePath, lockfile);
}
for (const [line, index] of lockfile.split("\n").map((text, i) => [text, i + 1] as const)) {
  const tarball = /tarball: ([^,}\s]+)/.exec(line)?.[1];
  if (tarball && !tarball.startsWith(REGISTRY))
    problems.push(`pnpm-lock.yaml:${index} fetches a tarball from ${tarball}`);
  if (/resolution: \{[^}]*\b(type: git|repo:|commit:)/.test(line))
    problems.push(`pnpm-lock.yaml:${index} resolves from git`);
  if (
    /^\s+resolution: \{/.test(line) &&
    !line.includes("integrity:") &&
    !line.includes("directory:")
  )
    problems.push(`pnpm-lock.yaml:${index} has no integrity`);
}

type Manifest = {
  name: string;
  private?: boolean;
  files?: string[];
  scripts?: Record<string, string>;
};
const manifests = ["packages", "examples"].flatMap((dir) =>
  fs
    .readdirSync(path.join(repoRoot, dir))
    .map((name) => path.join(dir, name, "package.json"))
    .filter((file) => fs.existsSync(path.join(repoRoot, file))),
);
for (const file of manifests) {
  const manifest = readJson<Manifest>(path.join(repoRoot, file));
  for (const script of INSTALL_SCRIPTS)
    if (manifest.scripts?.[script]) problems.push(`${file} defines the ${script} script`);
  if (!manifest.private && JSON.stringify(manifest.files) !== JSON.stringify(["dist"]))
    problems.push(`${file} publishes ${JSON.stringify(manifest.files)} instead of ["dist"]`);
}

// A dependency left out of peerDependencies is bundled into dist with its whole node_modules path
for (const name of fs.readdirSync(path.join(repoRoot, "packages"))) {
  const dist = path.join(repoRoot, "packages", name, "dist");
  if (fs.existsSync(path.join(dist, "node_modules")))
    problems.push(`packages/${name}/dist bundles node_modules; declare the dependency as a peer`);
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exitCode = 1;
} else {
  console.log(
    `pnpm-lock.yaml and ${manifests.length} package manifests pass the supply chain checks`,
  );
}
