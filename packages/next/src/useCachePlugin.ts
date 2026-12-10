import { transformHoistInlineDirective, transformWrapExport } from "@vitejs/plugin-rsc/transforms";
import path from "node:path";
import { parseAst, type Plugin } from "vite";
import { FS_NAME, modulePath } from "./constants.ts";
import type { UseCacheFunction } from "./useCache.ts";

const USE_CACHE_DIRECTIVE = /^use cache(?::\s*([\w-]+))?$/;
const WRAP_USE_CACHE = "__rscTestkitWrapUseCache";
const ANONYMOUS_HOISTED_NAME = "anonymous_server_function";

type AstNode = { type: string; start: number; [key: string]: unknown };

type SourceLocations = {
  // Locations of the functions with an inline "use cache", in source order
  inline: string[];
  // Locations of the exported values of a module with a file-level "use cache", by export name
  exports: Map<string, string>;
};

function isNode(value: unknown): value is AstNode {
  return typeof value === "object" && value !== null && typeof (value as AstNode).type === "string";
}

function directivesOf(body: unknown) {
  if (!Array.isArray(body)) return [];
  return body
    .map((node) => (node as { directive?: string }).directive)
    .filter((directive) => directive !== undefined);
}

function hasUseCache(body: unknown) {
  return directivesOf(body).some((directive) => USE_CACHE_DIRECTIVE.test(directive));
}

function fileDirectiveOf(program: { body: unknown }) {
  return directivesOf(program.body).find((directive) => USE_CACHE_DIRECTIVE.test(directive));
}

const FUNCTION_TYPES = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
]);

// Starts of the functions with an inline "use cache", in source order
function inlineUseCacheStarts(program: AstNode) {
  const starts: number[] = [];
  const visit = (node: AstNode) => {
    if (FUNCTION_TYPES.has(node.type) && isNode(node.body) && hasUseCache(node.body.body))
      starts.push(node.start);
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.filter(isNode).forEach(visit);
      else if (isNode(value)) visit(value);
    }
  };
  visit(program);
  return starts.toSorted((a, b) => a - b);
}

// The node transformWrapExport passes as valueNode, for each export name
function exportValueStarts(program: AstNode) {
  const starts = new Map<string, number>();
  for (const node of program.body as AstNode[]) {
    if (node.type === "ExportDefaultDeclaration")
      starts.set("default", (node.declaration as AstNode).start);
    if (node.type !== "ExportNamedDeclaration" || !isNode(node.declaration)) continue;
    const declaration = node.declaration as AstNode & {
      id?: { name: string };
      declarations?: { id: AstNode & { name?: string }; init: AstNode | null }[];
    };
    if (declaration.id) starts.set(declaration.id.name, declaration.start);
    for (const declarator of declaration.declarations ?? [])
      if (declarator.id.type === "Identifier" && declarator.init)
        starts.set(declarator.id.name!, declarator.init.start);
  }
  return starts;
}

function lineColumn(code: string, offset: number) {
  const before = code.slice(0, offset).split("\n");
  return `${before.length}:${before.at(-1)!.length + 1}`;
}

function sourceLang(id: string) {
  const extension = path.extname(id.split("?")[0]);
  if (/^\.[cm]?tsx?$/.test(extension)) return extension.endsWith("x") ? "tsx" : "ts";
  return extension === ".jsx" ? "jsx" : "js";
}

function applies(environment: string, id: string) {
  return environment === "rsc" && !id.includes("/node_modules/");
}

function wrapCall(fn: UseCacheFunction, value: string) {
  return `${WRAP_USE_CACHE}(${JSON.stringify(fn)}, ${value})`;
}

// Next.js turns "use cache" functions into calls to its cache wrapper with its compiler. The adapter rewrites them on
// the rsc side with plugin-rsc's directive transforms instead, so each call runs in a Next.js cache scope without
// storing the result, as in Draft Mode.
// The transforms need JavaScript, so they run after TypeScript and JSX are compiled, which moves the code. The
// locations recorded for each call are therefore read from the source before that, and matched by source order
export function useCacheOnServer(): Plugin[] {
  const locations = new Map<string, SourceLocations>();

  const readLocations: Plugin = {
    name: `${FS_NAME}:use-cache-locations`,
    enforce: "pre",
    transform: {
      filter: { code: "use cache" },
      handler(code, id) {
        if (!applies(this.environment.name, id)) return;
        const program = parseAst(code, { lang: sourceLang(id) }) as unknown as AstNode;
        const file = path
          .relative(this.environment.config.root, id.split("?")[0])
          .split(path.sep)
          .join("/");
        const at = (start: number) => `${file}:${lineColumn(code, start)}`;
        locations.set(id, {
          inline: inlineUseCacheStarts(program).map(at),
          exports: new Map(
            [...exportValueStarts(program)].map(([name, start]) => [name, at(start)]),
          ),
        });
      },
    },
  };

  const wrap: Plugin = {
    name: `${FS_NAME}:use-cache`,
    transform: {
      filter: { code: "use cache" },
      handler(code, id) {
        if (!applies(this.environment.name, id)) return null;
        const source = locations.get(id);
        const fallback = path.relative(this.environment.config.root, id.split("?")[0]);
        const ast = parseAst(code);
        const runtimeImport = `import { wrapUseCache as ${WRAP_USE_CACHE} } from ${JSON.stringify(modulePath("useCache"))};\n`;
        const fileDirective = fileDirectiveOf(ast);
        if (fileDirective !== undefined) {
          const kind = USE_CACHE_DIRECTIVE.exec(fileDirective)?.[1] ?? "default";
          const { output } = transformWrapExport(code, ast, {
            runtime: (value, name, meta) =>
              wrapCall(
                {
                  kind,
                  name:
                    meta.declName ??
                    meta.defaultExportIdentifierName ??
                    (name === "default" ? undefined : name),
                  location: source?.exports.get(name) ?? fallback,
                },
                value,
              ),
            rejectNonAsyncFunction: true,
          });
          if (!output.hasChanged()) return null;
          output.prepend(runtimeImport);
          return { code: output.toString(), map: output.generateMap({ hires: "boundary" }) };
        }
        const starts = inlineUseCacheStarts(ast as unknown as AstNode);
        const { output } = transformHoistInlineDirective(code, ast, {
          directive: USE_CACHE_DIRECTIVE,
          rejectNonAsyncFunction: true,
          noExport: true,
          runtime: (value, hoistedName, meta) => {
            const name = hoistedName.replace(/^\$\$hoist_\d+_/, "");
            return wrapCall(
              {
                kind: meta.directiveMatch[1] ?? "default",
                name: name === ANONYMOUS_HOISTED_NAME ? undefined : name,
                location:
                  source?.inline[starts.indexOf((meta.valueNode as unknown as AstNode).start)] ??
                  fallback,
              },
              value,
            );
          },
        });
        if (!output.hasChanged()) return null;
        output.prepend(runtimeImport);
        return { code: output.toString(), map: output.generateMap({ hires: "boundary" }) };
      },
    },
  };

  return [readLocations, wrap];
}
