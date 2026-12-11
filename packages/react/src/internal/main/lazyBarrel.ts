import fs from "node:fs";
import path from "node:path";
import { hasDirective } from "@vitejs/plugin-rsc/transforms";
import { createFilter, normalizePath, parseAst, type Plugin } from "vite";
import { PLUGIN_NAME } from "../shared/constants.ts";
import { applyEdits, keyName, type Edit, type Node } from "./ast.ts";
import type { TransformDependencies } from "./transformDependencies.ts";

type Binding = { source: string; imported: string };

type ModuleExports = {
  local: Set<string>;
  // A namespace (`export * as x from`, or an imported namespace exported again) is not one binding, so it is never followed
  reexports: Map<string, Binding | "namespace">;
  stars: string[];
  // "use client" and "use server" modules are reference boundaries that plugin-rsc rewrites, so they are never skipped
  boundary: boolean;
};

type Target = { file: string; name: string };

type Resolve = (source: string, importer: string) => Promise<string | undefined>;

const SCRIPT_RE = /\.[cm]?[jt]sx?$/;
const IDENTIFIER_RE = /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u;

function cleanUrl(id: string) {
  return id.replace(/[?#].*$/, "");
}

function isTypeOnly(node: Node) {
  return node.importKind === "type" || node.exportKind === "type";
}

function bindingNames(node: Node | null | undefined): string[] {
  if (!node) return [];
  switch (node.type) {
    case "Identifier":
      return [node.name as string];
    case "ObjectPattern":
      return (node.properties as Node[]).flatMap((property) =>
        bindingNames(
          property.type === "RestElement" ? (property.argument as Node) : (property.value as Node),
        ),
      );
    case "ArrayPattern":
      return (node.elements as (Node | null)[]).flatMap((element) => bindingNames(element));
    case "RestElement":
      return bindingNames(node.argument as Node);
    case "AssignmentPattern":
      return bindingNames(node.left as Node);
    default:
      return [];
  }
}

function declaredNames(declaration: Node) {
  if (declaration.declare === true) return [];
  switch (declaration.type) {
    case "VariableDeclaration":
      return (declaration.declarations as Node[]).flatMap((declarator) =>
        bindingNames(declarator.id as Node),
      );
    case "FunctionDeclaration":
    case "ClassDeclaration":
    case "TSEnumDeclaration":
    case "TSModuleDeclaration":
      return declaration.id ? [keyName(declaration.id as Node)] : [];
    default:
      return [];
  }
}

// Vite's parseAst does not pick the language from the file name, and a barrel may be TypeScript in a linked workspace package
function languageOf(file: string) {
  if (/\.[cm]?ts$/.test(file)) return "ts";
  if (file.endsWith(".tsx")) return "tsx";
  if (file.endsWith(".jsx")) return "jsx";
  return "js";
}

// Returns undefined for modules that are not ES modules (CommonJS, `export =`), whose exports cannot be read statically
export function readExports(code: string, file: string): ModuleExports | undefined {
  let body: Node[];
  try {
    body = (parseAst(code, { lang: languageOf(file) }) as unknown as { body: Node[] }).body;
  } catch {
    return undefined;
  }
  const imports = new Map<string, Binding | "namespace">();
  const exports: ModuleExports = {
    local: new Set(),
    reexports: new Map(),
    stars: [],
    boundary:
      hasDirective(body as never, "use client") || hasDirective(body as never, "use server"),
  };
  let esm = false;
  for (const node of body) {
    switch (node.type) {
      case "ImportDeclaration": {
        esm = true;
        if (isTypeOnly(node)) break;
        const source = (node.source as Node).value as string;
        for (const specifier of node.specifiers as Node[]) {
          if (isTypeOnly(specifier)) continue;
          const local = (specifier.local as Node).name as string;
          if (specifier.type === "ImportNamespaceSpecifier") {
            imports.set(local, "namespace");
            continue;
          }
          const imported =
            specifier.type === "ImportDefaultSpecifier"
              ? "default"
              : keyName(specifier.imported as Node);
          imports.set(local, { source, imported });
        }
        break;
      }
      case "ExportNamedDeclaration": {
        esm = true;
        if (isTypeOnly(node)) break;
        if (node.declaration) {
          for (const name of declaredNames(node.declaration as Node)) exports.local.add(name);
          break;
        }
        const source = node.source ? ((node.source as Node).value as string) : undefined;
        for (const specifier of node.specifiers as Node[]) {
          if (isTypeOnly(specifier)) continue;
          const local = keyName(specifier.local as Node);
          const exported = keyName(specifier.exported as Node);
          const binding = source ? { source, imported: local } : imports.get(local);
          if (!binding) exports.local.add(exported);
          else exports.reexports.set(exported, binding);
        }
        break;
      }
      case "ExportDefaultDeclaration":
        esm = true;
        exports.local.add("default");
        break;
      case "ExportAllDeclaration":
        esm = true;
        if (isTypeOnly(node)) break;
        if (node.exported) exports.reexports.set(keyName(node.exported as Node), "namespace");
        else exports.stars.push((node.source as Node).value as string);
        break;
      case "TSExportAssignment":
        return undefined;
    }
  }
  return esm ? exports : undefined;
}

function sideEffectsMatcher(sideEffects: unknown, packageDir: string): (file: string) => boolean {
  if (typeof sideEffects === "boolean") return () => sideEffects;
  if (Array.isArray(sideEffects)) {
    // The same reading as Vite and Rollup: a pattern without "/" matches the file name in any directory
    const patterns = sideEffects
      .filter((pattern): pattern is string => typeof pattern === "string")
      .map((pattern) => (pattern.includes("/") ? pattern : `**/${pattern}`));
    if (patterns.length === 0) return () => false;
    return createFilter(patterns, null, { resolve: packageDir });
  }
  return () => true;
}

type PackageSideEffects = { file: string; hasSideEffects: (file: string) => boolean } | null;

// Parsed exports and package.json files are shared by every transform until a file changes
export class BarrelCaches {
  readonly exports = new Map<string, ModuleExports | undefined>();
  readonly packages = new Map<string, PackageSideEffects>();

  forget(file: string) {
    this.exports.delete(file);
    if (path.basename(file) === "package.json") this.packages.clear();
  }
}

// Follows imports through barrels that package.json declares free of side effects, the modules Turbopack and webpack skip.
// One instance per transform, so the files it reads are recorded for that module
export class BarrelResolver {
  constructor(
    private readonly caches: BarrelCaches,
    private readonly resolve: Resolve,
    private readonly onRead: (file: string) => void,
  ) {}

  private readExports(file: string) {
    this.onRead(file);
    if (!this.caches.exports.has(file)) {
      let code: string | undefined;
      try {
        code = fs.readFileSync(file, "utf8");
      } catch {
        code = undefined;
      }
      this.caches.exports.set(file, code === undefined ? undefined : readExports(code, file));
    }
    return this.caches.exports.get(file);
  }

  private nearestPackage(dir: string): PackageSideEffects {
    if (this.caches.packages.has(dir)) return this.caches.packages.get(dir)!;
    const file = path.join(dir, "package.json");
    let found: PackageSideEffects;
    if (fs.existsSync(file)) {
      let sideEffects: unknown;
      try {
        sideEffects = (JSON.parse(fs.readFileSync(file, "utf8")) as { sideEffects?: unknown })
          .sideEffects;
      } catch {
        sideEffects = undefined;
      }
      found = { file, hasSideEffects: sideEffectsMatcher(sideEffects, normalizePath(dir)) };
    } else {
      const parent = path.dirname(dir);
      found = parent === dir ? null : this.nearestPackage(parent);
    }
    this.caches.packages.set(dir, found);
    return found;
  }

  isSideEffectFree(file: string) {
    const found = this.nearestPackage(path.dirname(file));
    if (!found) return false;
    this.onRead(found.file);
    return !found.hasSideEffects(normalizePath(file));
  }

  // The module that declares `name`, reached through re-exports only. Each module passed through is skipped,
  // so it must be declared free of side effects and must not be a reference boundary
  async findDeclaration(
    file: string,
    name: string,
    seen = new Set<string>(),
  ): Promise<Target | undefined> {
    const key = `${file}\0${name}`;
    if (seen.has(key)) return undefined;
    seen.add(key);
    const exports = this.readExports(file);
    if (!exports) return undefined;
    if (exports.local.has(name)) return { file, name };
    if (exports.boundary || !this.isSideEffectFree(file)) return undefined;
    const reexport = exports.reexports.get(name);
    if (reexport === "namespace") return undefined;
    if (reexport) {
      const target = await this.resolve(reexport.source, file);
      return target ? this.findDeclaration(target, reexport.imported, seen) : undefined;
    }
    if (name === "default") return undefined;
    const providers: string[] = [];
    for (const source of exports.stars) {
      const target = await this.resolve(source, file);
      if (!target) return undefined;
      const names = await this.exportNames(target, new Set());
      if (!names) return undefined;
      if (names.has(name)) providers.push(target);
    }
    // A name provided by several `export *` is ambiguous and not exported at all; the original import reports that
    if (providers.length !== 1) return undefined;
    return this.findDeclaration(providers[0], name, seen);
  }

  private async exportNames(file: string, seen: Set<string>): Promise<Set<string> | undefined> {
    if (seen.has(file)) return new Set();
    seen.add(file);
    const exports = this.readExports(file);
    if (!exports) return undefined;
    const names = new Set([...exports.local, ...exports.reexports.keys()]);
    for (const source of exports.stars) {
      const target = await this.resolve(source, file);
      if (!target) return undefined;
      const nested = await this.exportNames(target, seen);
      if (!nested) return undefined;
      for (const name of nested) if (name !== "default") names.add(name);
    }
    return names;
  }
}

function specifierName(name: string) {
  return IDENTIFIER_RE.test(name) ? name : JSON.stringify(name);
}

function importedName(specifier: Node) {
  return specifier.type === "ImportDefaultSpecifier"
    ? "default"
    : keyName(specifier.imported as Node);
}

async function rewriteImport(
  code: string,
  node: Node,
  importer: string,
  barrels: BarrelResolver,
  resolve: Resolve,
): Promise<Edit | undefined> {
  if (isTypeOnly(node) || ((node.attributes as Node[] | undefined) ?? []).length > 0)
    return undefined;
  const specifiers = node.specifiers as Node[];
  if (
    specifiers.length === 0 ||
    specifiers.some((specifier) => specifier.type === "ImportNamespaceSpecifier")
  )
    return undefined;
  const file = await resolve((node.source as Node).value as string, importer);
  // Nothing is skipped unless the first module can be
  if (!file || !barrels.isSideEffectFree(file)) return undefined;
  const targets: Target[] = [];
  for (const specifier of specifiers) {
    const target = await barrels.findDeclaration(file, importedName(specifier));
    if (!target) return undefined;
    targets.push(target);
  }
  if (targets.every((target) => target.file === file)) return undefined;
  const byFile = new Map<string, string[]>();
  targets.forEach((target, index) => {
    const local = (specifiers[index].local as Node).name as string;
    const list = byFile.get(target.file) ?? [];
    list.push(`${specifierName(target.name)} as ${local}`);
    byFile.set(target.file, list);
  });
  const original = code.slice(node.start, node.end);
  // Without a source map, keeping the line count keeps the lines after the import where they were
  const newlines = "\n".repeat(original.split("\n").length - 1);
  const text = [...byFile]
    .map(([target, names]) => `import { ${names.join(", ")} } from ${JSON.stringify(target)};`)
    .join(" ");
  return { start: node.start, end: node.end, text: text + newlines };
}

export function lazyBarrelPlugin(dependencies: TransformDependencies): Plugin {
  const caches = new BarrelCaches();
  dependencies.onFileChange((file) => caches.forget(file));
  return {
    name: `${PLUGIN_NAME}:lazy-barrel`,
    applyToEnvironment: (environment) => environment.name === "rsc",
    transform: {
      filter: { code: /\bimport\b/ },
      async handler(code, id) {
        const file = cleanUrl(id);
        if (id.startsWith("\0") || !path.isAbsolute(file) || !SCRIPT_RE.test(file)) return;
        dependencies.begin(id);
        let body: Node[];
        try {
          body = (parseAst(code) as unknown as { body: Node[] }).body;
        } catch {
          return;
        }
        const resolve: Resolve = async (source, importer) => {
          const resolved = await this.resolve(source, importer, { skipSelf: true });
          dependencies.addResolve(id, [source, importer, resolved?.id ?? null]);
          if (!resolved || resolved.external || resolved.id.startsWith("\0")) return undefined;
          const target = cleanUrl(resolved.id);
          return path.isAbsolute(target) && SCRIPT_RE.test(target) ? target : undefined;
        };
        const barrels = new BarrelResolver(caches, resolve, (read) =>
          dependencies.addFile(id, read),
        );
        const edits: Edit[] = [];
        for (const node of body) {
          if (node.type !== "ImportDeclaration") continue;
          const edit = await rewriteImport(code, node, file, barrels, resolve);
          if (edit) edits.push(edit);
        }
        if (edits.length === 0) return;
        return { code: applyEdits(code, edits), map: null };
      },
    },
  };
}
