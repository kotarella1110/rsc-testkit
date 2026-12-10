import { hasDirective, transformDirectiveProxyExport } from "@vitejs/plugin-rsc/transforms";
import { parseAst, type Plugin } from "vite";
import { keyName, walk, type Node } from "./ast.ts";
import { INJECTED, PACKAGE_NAME, PLUGIN_NAME } from "../shared/constants.ts";
import { CLIENT_RUNTIME } from "../unstable/pluginRsc.ts";

type Edit = { start: number; end: number; text: string };

const SERVER_ONLY_ID = `\0${PLUGIN_NAME}:server-only`;
const PREFETCH_PREFIX = `virtual:${PLUGIN_NAME}/prefetch?`;

function applyEdits(code: string, edits: Edit[]) {
  return edits
    .toSorted((a, b) => b.start - a.start)
    .reduce(
      (output, edit) => output.slice(0, edit.start) + edit.text + output.slice(edit.end),
      code,
    );
}

function fileOf(id: string) {
  return id.split("?")[0];
}

function isTarget(id: string) {
  return !id.includes("/node_modules/") && /\.[cm]?[jt]sx?$/.test(fileOf(id));
}

function serverImportEdits(body: Node[], importer: string) {
  const edits: Edit[] = [];
  const sources: string[] = [];
  for (const node of body) {
    if (node.type !== "ImportDeclaration") continue;
    const attributes = (node.attributes as Node[] | undefined) ?? [];
    const isServer = attributes.some(
      (attribute) =>
        keyName(attribute.key as Node) === "env" &&
        (attribute.value as Node).value === "react-server",
    );
    if (!isServer) continue;
    const source = (node.source as Node).value as string;
    sources.push(source);
    const specifiers = node.specifiers as Node[];
    const call = `__rscRef(${JSON.stringify(source)}, ${JSON.stringify(importer)})`;
    const namespace = specifiers.find((s) => s.type === "ImportNamespaceSpecifier");
    const bindings = specifiers
      .filter((s) => s.type !== "ImportNamespaceSpecifier")
      .map((s) => {
        const local = (s.local as Node).name as string;
        return s.type === "ImportDefaultSpecifier"
          ? `default: ${local}`
          : `${keyName(s.imported as Node)}: ${local}`;
      });
    const declarations = [
      namespace ? `const ${(namespace.local as Node).name as string} = ${call};` : "",
      bindings.length > 0 ? `const { ${bindings.join(", ")} } = ${call};` : "",
    ];
    edits.push({
      start: node.start,
      end: node.end,
      text: declarations.join(" "),
    });
  }
  return { edits, sources };
}

function mockCallEdits(ast: Node, body: Node[], id: string): Edit[] {
  const locals = new Set<string>();
  for (const node of body) {
    if (node.type !== "ImportDeclaration" || (node.source as Node).value !== PACKAGE_NAME) continue;
    for (const specifier of node.specifiers as Node[]) {
      if (specifier.type === "ImportSpecifier" && keyName(specifier.imported as Node) === "rsc") {
        locals.add((specifier.local as Node).name as string);
      }
    }
  }
  if (locals.size === 0) return [];
  const edits: Edit[] = [];
  walk(ast, (node) => {
    if (node.type !== "CallExpression") return;
    const callee = node.callee as Node;
    if (callee.type !== "MemberExpression" || callee.computed) return;
    const object = callee.object as Node;
    const method = keyName(callee.property as Node);
    if (object.type !== "Identifier" || !locals.has(object.name as string)) return;
    if (method !== "mock" && method !== "unmock") return;
    const args = node.arguments as Node[];
    const first = args[0];
    if (!first) return;
    if (first.type === "ImportExpression") {
      const source = first.source as Node;
      if (source.type !== "Literal" || typeof source.value !== "string") return;
      edits.push({
        start: first.start,
        end: first.end,
        text: JSON.stringify(source.value),
      });
    }
    const expected = method === "mock" ? 2 : 1;
    if (args.length === expected) {
      edits.push({
        start: args[expected - 1].end,
        end: args[expected - 1].end,
        text: `, ${JSON.stringify(id)}`,
      });
    }
  });
  return edits;
}

// Resolves the reference key plugin-rsc assigns to a "use server" file on the rsc side
export type ServerReferenceKey = (file: string) => Promise<string>;

export function clientPlugins(serverReferenceKey: ServerReferenceKey): Plugin[] {
  return [
    {
      name: `${PLUGIN_NAME}:server-only`,
      enforce: "pre",
      resolveId(source) {
        if (source === "server-only") return SERVER_ONLY_ID;
      },
      load(id) {
        if (id === SERVER_ONLY_ID)
          return `throw new Error("A server-only module was imported from a Client Component. Import it only from Server Components.");`;
      },
    },
    {
      // A separate import instead of a call in the body: the body runs after every other import of the test file is evaluated
      name: `${PLUGIN_NAME}:prefetch`,
      enforce: "pre",
      resolveId(source) {
        if (source.startsWith(PREFETCH_PREFIX)) return `\0${source}`;
      },
      load(id) {
        if (id.startsWith(`\0${PREFETCH_PREFIX}`)) {
          // Only re-serialize what parses as JSON instead of embedding the id into code as is
          const refs = JSON.parse(
            decodeURIComponent(id.slice(PREFETCH_PREFIX.length + 1)),
          ) as unknown;
          return `import { __rscPrefetch } from ${JSON.stringify(INJECTED)};\n__rscPrefetch(${JSON.stringify(refs)});`;
        }
      },
    },
    {
      // Runs after TypeScript is stripped. Import attributes pass through the Vite 8 (Oxc) transform unchanged
      name: `${PLUGIN_NAME}:server-import`,
      transform(code, id) {
        if (!isTarget(id) || (!code.includes("react-server") && !code.includes(PACKAGE_NAME)))
          return;
        const ast = parseAst(code) as unknown as Node & { body: Node[] };
        const file = fileOf(id);
        const serverImports = serverImportEdits(ast.body, file);
        const edits = [...serverImports.edits, ...mockCallEdits(ast, ast.body, file)];
        if (edits.length === 0) return;
        // Request the prefetch from a second import rather than the body, which runs after all other imports and would delay the rsc transforms
        const prefetch = JSON.stringify(serverImports.sources.map((source) => [source, file]));
        // Prepended without new lines so line numbers stay correct without a source map
        const prefix =
          serverImports.sources.length > 0
            ? `import { __rscRef } from ${JSON.stringify(INJECTED)};import ${JSON.stringify(PREFETCH_PREFIX + encodeURIComponent(prefetch))};`
            : "";
        return { code: prefix + applyEdits(code, edits), map: null };
      },
    },
    {
      name: `${PLUGIN_NAME}:client-server-reference`,
      async transform(code, id) {
        if (!code.includes("use server") || !isTarget(id)) return;
        const ast = parseAst(code);
        if (!hasDirective(ast.body, "use server")) return;
        const referenceKey = await serverReferenceKey(fileOf(id));
        const result = transformDirectiveProxyExport(ast, {
          code,
          directive: "use server",
          rejectNonAsyncFunction: true,
          runtime: (name: string) =>
            `$$ReactClient.createServerReference(${JSON.stringify(`${referenceKey}#${name}`)}, $$ReactClient.callServer, undefined, undefined, ${JSON.stringify(name)})`,
        });
        if (!result?.output.hasChanged()) return;
        result.output.prepend(`import * as $$ReactClient from "${CLIENT_RUNTIME}";\n`);
        return {
          code: result.output.toString(),
          map: result.output.generateMap({ hires: "boundary" }),
        };
      },
    },
  ];
}
