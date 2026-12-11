import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { appRouterAliases, ESM_COPY_TO_CJS } from "./appRouterAliases.ts";

const require = createRequire(import.meta.url);
const nextRoot = path.dirname(require.resolve("next/package.json"));

type Side = "client" | "server";

// Entries that differ from createAppRouterApiAliases of Next.js on purpose. Any other difference, such as a new entry in Next.js, fails the test
const INTENTIONAL_DIFFERENCES: Record<
  Side,
  { added: Record<string, string>; omitted: Record<string, string> }
> = {
  client: { added: {}, omitted: {} },
  server: {
    added: {
      "next/script":
        'the module itself as an ESM copy: plugin-rsc cannot read the exports of a CommonJS "use client" module imported by a Server Component',
      "next/image":
        'the module itself as an ESM copy: plugin-rsc cannot read the exports of a CommonJS "use client" module imported by a Server Component',
    },
    omitted: {},
  },
};

// create-compiler-aliases loads server/require-hook, which replaces Module._resolveFilename and Module.prototype.require for the whole process
// and sends next/dist requires of *.shared-runtime modules to the Pages Router contexts. A child process keeps that out of the test worker
function nextAppRouterAliases(): Record<Side, Record<string, string>> {
  const script = `
    const { createAppRouterApiAliases } = require(process.argv[1]);
    process.stdout.write(JSON.stringify({ server: createAppRouterApiAliases(true), client: createAppRouterApiAliases(false) }));
  `;
  const output = execFileSync(
    process.execPath,
    ["-e", script, require.resolve("next/dist/build/create-compiler-aliases")],
    { encoding: "utf8" },
  );
  const bySide = JSON.parse(output) as Record<Side, Record<string, string>>;
  const specifiers = (aliases: Record<string, string>) =>
    Object.fromEntries(
      Object.entries(aliases).map(([file, target]) => {
        const relative = path.relative(nextRoot, file);
        expect(relative).toMatch(/^[\w-]+\.js$/);
        return [`next/${relative.slice(0, -".js".length)}`, require.resolve(target)];
      }),
    );
  return { client: specifiers(bySide.client), server: specifiers(bySide.server) };
}

const REEXPORT_STATEMENTS = [
  /^module\.exports = require\((['"])(?<target>.+)\1\);?$/,
  /^export (?:\*|\{[^}]*\}) from (['"])(?<target>.+)\1;?$/,
];

function reexportedFile(file: string): string | undefined {
  const statements = fs
    .readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("//"));
  const targets = new Set(
    statements.map((statement) =>
      REEXPORT_STATEMENTS.map((pattern) => pattern.exec(statement)?.groups?.target).find(Boolean),
    ),
  );
  if (targets.size !== 1 || targets.has(undefined)) return undefined;
  return createRequire(file).resolve([...targets][0]!);
}

// Next.js points some entries at next/dist/api files and next/<name>.js at next/dist; both only re-export one module.
// Comparing the modules that hold the code lets an entry point either at the re-export or at the module behind it
function moduleWithCode(file: string): string {
  const cjs = file.replace(ESM_COPY_TO_CJS.find, ESM_COPY_TO_CJS.replacement);
  const reexported = reexportedFile(cjs);
  return reexported === undefined ? cjs : moduleWithCode(reexported);
}

function withoutKeys(aliases: Record<string, string>, keys: Record<string, string>) {
  return Object.fromEntries(Object.entries(aliases).filter(([key]) => !Object.hasOwn(keys, key)));
}

function mapValues(aliases: Record<string, string>, map: (file: string) => string) {
  return Object.fromEntries(Object.entries(aliases).map(([key, file]) => [key, map(file)]));
}

// Fails when an upgrade of Next.js changes the internals the adapter relies on
describe("Next.js internals", () => {
  test("the App Router replacements exist and each ESM copy on the rsc side has a CommonJS module at the same place for the test side", () => {
    for (const side of ["client", "server"] as const) {
      for (const file of Object.values(appRouterAliases(side))) {
        expect(fs.existsSync(file)).toBe(true);
        if (!ESM_COPY_TO_CJS.find.test(file)) continue;
        const cjs = file.replace(ESM_COPY_TO_CJS.find, ESM_COPY_TO_CJS.replacement);
        expect(fs.existsSync(cjs)).toBe(true);
      }
    }
  });

  describe("the App Router replacements load the modules createAppRouterApiAliases of Next.js picks", () => {
    const next = nextAppRouterAliases();

    test.each(["client", "server"] as const)("on the %s side", (side) => {
      const { added, omitted } = INTENTIONAL_DIFFERENCES[side];
      const ours = appRouterAliases(side);
      for (const key of Object.keys(added)) {
        expect(next[side]).not.toHaveProperty([key]);
        expect(moduleWithCode(ours[key])).toBe(moduleWithCode(require.resolve(key)));
      }
      for (const key of Object.keys(omitted)) {
        expect(next[side]).toHaveProperty([key]);
        expect(ours).not.toHaveProperty([key]);
      }
      expect(mapValues(withoutKeys(ours, added), moduleWithCode)).toEqual(
        mapValues(withoutKeys(next[side], omitted), moduleWithCode),
      );
    });
  });
});
