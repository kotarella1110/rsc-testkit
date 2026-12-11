export type Node = {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
};

export type Edit = { start: number; end: number; text: string };

export function applyEdits(code: string, edits: Edit[]) {
  return edits
    .toSorted((a, b) => b.start - a.start)
    .reduce(
      (output, edit) => output.slice(0, edit.start) + edit.text + output.slice(edit.end),
      code,
    );
}

function isNode(value: unknown): value is Node {
  return typeof value === "object" && value !== null && typeof (value as Node).type === "string";
}

export function walk(node: Node, visit: (node: Node) => void) {
  visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) for (const child of value) if (isNode(child)) walk(child, visit);
    if (isNode(value)) walk(value, visit);
  }
}

export function keyName(node: Node) {
  return node.type === "Identifier" ? (node.name as string) : String(node.value);
}
