import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, ".");
const INTERNALS = path.join(SRC, "internals");
const NOT_SOURCE = /\.test\.tsx?$|(^|\/)__(tests|fixtures)__(\/|$)/;
const NEXT_DIST = /\bnext\/dist\b/;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (file === INTERNALS || NOT_SOURCE.test(path.relative(SRC, file))) return [];
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

// Comments may still name the Next.js types the code mirrors. Block comments keep their line breaks so the line numbers stay
function withoutComments(source: string) {
  return source
    .replaceAll(/\/\*[\s\S]*?\*\//g, (comment) => comment.replaceAll(/[^\n]/g, ""))
    .replaceAll(/\/\/.*$/gm, "");
}

function nextDistLines(file: string) {
  return withoutComments(fs.readFileSync(file, "utf8"))
    .split("\n")
    .flatMap((text, index) =>
      NEXT_DIST.test(text) ? [`${path.relative(SRC, file)}:${index + 1} ${text.trim()}`] : [],
    );
}

it("scans the sources outside src/internals", () => {
  const scanned = sourceFiles(SRC).map((file) => path.relative(SRC, file));
  expect(scanned).toEqual(expect.arrayContaining(["cache.ts", "plugin.ts", "route.ts"]));
  expect(scanned.filter((file) => file.startsWith("internals/"))).toEqual([]);
});

it("loads next/dist only from src/internals", () => {
  expect(sourceFiles(SRC).flatMap(nextDistLines)).toEqual([]);
});
