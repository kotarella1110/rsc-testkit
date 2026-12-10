import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const SRC = path.resolve(import.meta.dirname, ".");
const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(file);
    return /\.tsx?$/.test(entry.name) ? [file] : [];
  });
}

// The whole text is scanned instead of only the string literals: TypeScript 7 has no JavaScript API to parse with,
// and the comments are in English as well
function japaneseLines(file: string) {
  return fs
    .readFileSync(file, "utf8")
    .split("\n")
    .flatMap((text, index) =>
      JAPANESE.test(text) ? [`${path.relative(SRC, file)}:${index + 1} ${text.trim()}`] : [],
    );
}

it("keeps src, error messages included, in English", () => {
  expect(sourceFiles(SRC).flatMap(japaneseLines)).toEqual([]);
});
