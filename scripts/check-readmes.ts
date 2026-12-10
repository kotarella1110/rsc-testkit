import fs from "node:fs";
import path from "node:path";
import { repoRoot } from "./lib/tempProject.ts";

type Item = { line: number; text: string };

type Outline = {
  headings: Item[];
  codeBlocks: Item[];
  tables: Item[];
};

// Headings and tables inside code blocks are code, so the fences are followed first
function outline(markdown: string): Outline {
  const result: Outline = { headings: [], codeBlocks: [], tables: [] };
  const lines = markdown.split("\n");
  let fence: { marker: string; line: number; body: string[] } | undefined;
  let inTable = false;
  for (const [index, text] of lines.entries()) {
    const line = index + 1;
    const fenceMarker = /^\s*(`{3,}|~{3,})/.exec(text)?.[1];
    if (fence) {
      if (
        fenceMarker &&
        fenceMarker[0] === fence.marker[0] &&
        fenceMarker.length >= fence.marker.length
      ) {
        result.codeBlocks.push({ line: fence.line, text: fence.body.join("\n") });
        fence = undefined;
      } else {
        fence.body.push(text);
      }
      continue;
    }
    if (fenceMarker) {
      fence = { marker: fenceMarker, line, body: [text.trim()] };
      continue;
    }
    const heading = /^(#{1,6})\s/.exec(text);
    if (heading) result.headings.push({ line, text: heading[1] });
    const isTableRow = /^\s*\|/.test(text);
    if (isTableRow && !inTable) result.tables.push({ line, text: "" });
    inTable = isTableRow;
  }
  return result;
}

function where(file: string, item: Item | undefined) {
  const relative = path.relative(repoRoot, file);
  return item ? `${relative}:${item.line}` : `the end of ${relative}`;
}

function levels(items: Item[]) {
  return items.map((item) => item.text.length);
}

function compare(english: string, japanese: string) {
  const en = outline(fs.readFileSync(english, "utf8"));
  const ja = outline(fs.readFileSync(japanese, "utf8"));
  const problems: string[] = [];
  const enLevels = levels(en.headings);
  const jaLevels = levels(ja.headings);
  const headingAt = enLevels.findIndex((level, index) => level !== jaLevels[index]);
  if (headingAt !== -1 || enLevels.length !== jaLevels.length) {
    const index = headingAt === -1 ? Math.min(enLevels.length, jaLevels.length) : headingAt;
    problems.push(
      `Headings differ (${en.headings.length} and ${ja.headings.length}), first at ${where(english, en.headings[index])} and ${where(japanese, ja.headings[index])}`,
    );
  }

  const codeAt = en.codeBlocks.findIndex(
    (block, index) => block.text !== ja.codeBlocks[index]?.text,
  );
  if (codeAt !== -1 || en.codeBlocks.length !== ja.codeBlocks.length) {
    const index = codeAt === -1 ? Math.min(en.codeBlocks.length, ja.codeBlocks.length) : codeAt;
    problems.push(
      `Code blocks differ (${en.codeBlocks.length} and ${ja.codeBlocks.length}), first at ${where(english, en.codeBlocks[index])} and ${where(japanese, ja.codeBlocks[index])}`,
    );
  }

  if (en.tables.length !== ja.tables.length)
    problems.push(
      `Tables differ in number (${en.tables.length} and ${ja.tables.length}): ${path.relative(repoRoot, english)} has them at lines ${en.tables.map((table) => table.line).join(", ")}, ${path.relative(repoRoot, japanese)} at ${ja.tables.map((table) => table.line).join(", ")}`,
    );
  return problems;
}

function findPairs(dir: string): [string, string][] {
  const pairs: [string, string][] = [];
  const japanese = path.join(dir, "README.ja.md");
  if (fs.existsSync(japanese)) pairs.push([path.join(dir, "README.md"), japanese]);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith(".") || entry.name === "node_modules")
      continue;
    pairs.push(...findPairs(path.join(dir, entry.name)));
  }
  return pairs;
}

const pairs = findPairs(repoRoot);
const problems = pairs.flatMap(([english, japanese]) => compare(english, japanese));
if (problems.length > 0) {
  for (const problem of problems) console.error(problem);
  console.error(
    "\nREADME.md and README.ja.md must have the same headings, code blocks and tables. Change both in the same commit.",
  );
  process.exit(1);
}
console.log(`${pairs.length} README pairs have the same headings, code blocks and tables`);
