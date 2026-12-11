import fs from "node:fs";
import path from "node:path";
import { fc } from "@fast-check/vitest";
import { afterEach, describe, expect, it } from "vitest";
import { createApp, run, startModules } from "../../__tests__/helpers.ts";
import type { RscTestkitOptions } from "../shared/types.ts";
import { createModuleRunner } from "../unstable/moduleRunner.ts";
import { readExports } from "./lazyBarrel.ts";

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
});

const HOOK = [
  'import { createContext, useContext } from "react";',
  "const HookContext = createContext(null);",
  "export const useHook = () => useContext(HookContext);",
  "",
].join("\n");

function options(lazyBarrel?: boolean, packages = ["barrel"]): RscTestkitOptions {
  return {
    server: {
      lazyBarrel,
      plugins: () => [
        {
          name: "test:no-external",
          configEnvironment(name) {
            return name === "rsc" ? { resolve: { noExternal: packages } } : undefined;
          },
        },
      ],
    },
  };
}

function setup(files: Record<string, string>) {
  const app = createApp();
  cleanups.push(app.remove);
  for (const [name, contents] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(app.file(name)), { recursive: true });
    fs.writeFileSync(app.file(name), contents);
  }
  return app;
}

function barrel(packageJson: object, files: Record<string, string>) {
  return Object.fromEntries([
    [
      "node_modules/barrel/package.json",
      JSON.stringify({ name: "barrel", type: "module", main: "index.js", ...packageJson }),
    ],
    ...Object.entries(files).map(([name, contents]) => [`node_modules/barrel/${name}`, contents]),
  ]);
}

const sideEffectFree = barrel(
  { sideEffects: false },
  {
    "index.js": 'export { helper } from "./helper.js";\nexport * from "./hook.js";\n',
    "helper.js": 'export const helper = () => "helper";\n',
    "hook.js": HOOK,
  },
);

async function transform(
  app: ReturnType<typeof createApp>,
  entry: string,
  rewrite: boolean | undefined,
) {
  const result = await run(app, entry, { options: options(rewrite) });
  const visited = [...result.outcomes.keys()]
    .filter((id) => id.includes("/node_modules/barrel/"))
    .map((id) => id.replace(/^.*\/node_modules\/barrel\//, "").replace(/\?.*$/, ""))
    .toSorted();
  return { code: result.codes.get(app.file(entry))!, visited };
}

describe("server.lazyBarrel rewriting imports through barrels free of side effects", () => {
  it("imports the binding from the module that declares it, so the other modules are not loaded", async () => {
    const app = setup({
      ...sideEffectFree,
      "page.ts": 'import { helper } from "barrel";\nexport const value = helper();\n',
    });
    const { code, visited } = await transform(app, "page.ts", true);
    expect(code).toContain('__vite_ssr_import__("/node_modules/barrel/helper.js');
    expect(visited).toEqual(["helper.js"]);
  });

  it.each([
    [
      "import then export",
      'import { helper as local } from "./helper.js";\nimport { useHook } from "./hook.js";\nexport { local as helper, useHook };\n',
    ],
    ["export *", 'export * from "./helper.js";\nexport * from "./hook.js";\n'],
    ["a nested barrel", 'export * from "./nested.js";\nexport * from "./hook.js";\n'],
  ])("follows %s", async (_, index) => {
    const app = setup({
      ...barrel(
        { sideEffects: false },
        {
          "index.js": index,
          "nested.js": 'export { helper } from "./helper.js";\n',
          "helper.js": 'export const helper = () => "helper";\n',
          "hook.js": HOOK,
        },
      ),
      "page.ts": 'import { helper } from "barrel";\nexport const value = helper();\n',
    });
    expect((await transform(app, "page.ts", true)).visited).toEqual(["helper.js"]);
  });

  it.each([
    ["re-exported", 'export { "*" as helper } from "./helper.js";'],
    [
      "imported and exported again",
      'import { "*" as h } from "./helper.js";\nexport { h as helper };',
    ],
  ])(
    'follows a binding named "*" %s, rather than taking it for a namespace',
    async (_, reexport) => {
      const app = setup({
        ...barrel(
          { sideEffects: false },
          {
            "index.js": `${reexport}\nexport * from "./hook.js";\n`,
            "helper.js": 'const helper = () => "helper";\nexport { helper as "*" };\n',
            "hook.js": HOOK,
          },
        ),
        "page.ts": 'import { helper } from "barrel";\nexport const value = helper();\n',
      });
      const { code, visited } = await transform(app, "page.ts", true);
      expect(code).toContain('__vite_ssr_import__("/node_modules/barrel/helper.js');
      expect(visited).toEqual(["helper.js"]);
    },
  );

  it("follows a TypeScript barrel in a linked workspace package, skipping type exports", async () => {
    const app = setup({
      "packages/kit/package.json": JSON.stringify({ name: "kit", sideEffects: false }),
      "packages/kit/index.ts": [
        'export type { Theme } from "./hook.ts";',
        'export { helper } from "./helper.ts";',
        'export * from "./hook.ts";',
        "",
      ].join("\n"),
      "packages/kit/helper.ts": 'export const helper = (): string => "helper";\n',
      "packages/kit/hook.ts": `export type Theme = "light";\n${HOOK}`,
      "page.ts":
        'import { helper } from "./packages/kit/index.ts";\nexport const value = helper();\n',
    });
    const result = await run(app, "page.ts", { options: options(true) });
    expect(Object.keys(result.relative())).toEqual(["page.ts", "packages/kit/helper.ts"]);
  });

  it("keeps the line count of a multi-line import", async () => {
    const app = setup({
      ...sideEffectFree,
      "page.ts": 'import {\n  helper,\n} from "barrel";\nexport const value = helper();\n',
    });
    const line = async (rewrite: boolean) =>
      (await transform(app, "page.ts", rewrite)).code
        .split("\n")
        .findIndex((text) => text.includes("helper)()"));
    expect(await line(true)).toBe(await line(false));
  });

  it("matches the sideEffects patterns of package.json", async () => {
    const app = setup({
      ...barrel(
        { sideEffects: ["./setup.js"] },
        {
          "index.js": 'export { helper } from "./helper.js";\nexport * from "./hook.js";\n',
          "helper.js": 'export const helper = () => "helper";\n',
          "hook.js": HOOK,
        },
      ),
      "page.ts": 'import { helper } from "barrel";\nexport const value = helper();\n',
    });
    expect((await transform(app, "page.ts", true)).visited).toEqual(["helper.js"]);
  });

  describe("leaves the import as it is", () => {
    const page = 'import { helper } from "barrel";\nexport const value = helper();\n';

    it.each([
      [
        "without a side effect declaration",
        barrel(
          {},
          { "index.js": 'export { helper } from "./helper.js";\nexport * from "./hook.js";\n' },
        ),
      ],
      [
        "when the barrel matches a sideEffects pattern",
        barrel(
          { sideEffects: ["index.js"] },
          { "index.js": 'export { helper } from "./helper.js";\nexport * from "./hook.js";\n' },
        ),
      ],
      [
        "for a namespace re-export",
        barrel(
          { sideEffects: false },
          { "index.js": 'export * as helpers from "./helper.js";\nexport * from "./hook.js";\n' },
        ),
        'import { helpers } from "barrel";\nexport const value = helpers.helper();\n',
      ],
      [
        'for a "use client" barrel',
        barrel(
          { sideEffects: false },
          {
            "index.js": '"use client";\nexport { helper } from "./helper.js";\n',
          },
        ),
      ],
      [
        "for a name two export * provide",
        barrel(
          { sideEffects: false },
          {
            "index.js": 'export * from "./helper.js";\nexport * from "./other.js";\n',
            "other.js": 'export const helper = () => "other";\n',
          },
        ),
      ],
      [
        "for a CommonJS barrel",
        barrel(
          { sideEffects: false, type: "commonjs", main: "index.cjs" },
          { "index.cjs": 'module.exports = { helper: () => "helper" };\n' },
        ),
      ],
    ])("%s", async (_, files, entry = page) => {
      const app = setup({
        "node_modules/barrel/helper.js": 'export const helper = () => "helper";\n',
        "node_modules/barrel/hook.js": HOOK,
        ...files,
        "page.ts": entry,
      });
      const { visited } = await transform(app, "page.ts", true);
      expect(visited.some((file) => file.startsWith("index."))).toBe(true);
    });

    it("for a namespace import", async () => {
      const app = setup({
        ...sideEffectFree,
        "page.ts": 'import * as barrel from "barrel";\nexport const value = barrel.helper();\n',
      });
      expect((await transform(app, "page.ts", true)).visited).toContain("hook.js");
    });

    it("when server.lazyBarrel is false", async () => {
      const app = setup({ ...sideEffectFree, "page.ts": page });
      expect((await transform(app, "page.ts", false)).visited).toContain("hook.js");
    });

    it("when neither server.lazyBarrel nor an adapter turns it on", async () => {
      const app = setup({ ...sideEffectFree, "page.ts": page });
      expect((await transform(app, "page.ts", undefined)).visited).toContain("hook.js");
    });
  });

  it("is turned on by an adapter and off by server.lazyBarrel", async () => {
    const app = setup({
      ...sideEffectFree,
      "page.ts": 'import { helper } from "barrel";\nexport const value = helper();\n',
    });
    const adapter = { name: "test", server: { lazyBarrel: true } };
    const visited = async (rewrite: boolean | undefined) => {
      const base = options(rewrite);
      const result = await run(app, "page.ts", { options: { ...base, adapters: [adapter] } });
      return [...result.outcomes.keys()].some((id) => id.includes("/barrel/hook.js"));
    };
    expect(await visited(undefined)).toBe(false);
    expect(await visited(false)).toBe(true);
  });
});

async function evaluate(rewrite: boolean) {
  const app = setup({
    ...sideEffectFree,
    "page.ts": 'import { helper } from "barrel";\nexport const value = helper();\n',
  });
  const started = await startModules(app, [], options(rewrite));
  cleanups.push(started.close);
  const runner = createModuleRunner({
    fetchModule: (url, importer, fetchOptions) =>
      started.modules.fetchModule(url, importer ?? null, fetchOptions),
    getBuiltins: async () => started.modules.getBuiltins(),
  });
  cleanups.push(() => runner.close());
  return runner.import<{ value: string }>(started.url("page.ts"));
}

describe("evaluating on the server side", () => {
  it("does not evaluate a module that calls createContext at the top level", async () => {
    expect((await evaluate(true)).value).toBe("helper");
  });

  it("evaluates it without the rewrite, which fails under the react-server condition", async () => {
    await expect(evaluate(false)).rejects.toThrow(/createContext is not a function/);
  });
});

describe("the transform cache", () => {
  // A linked workspace package is not covered by the lockfile, so its barrel can change between runs
  const linked = {
    "packages/barrel/package.json": JSON.stringify({ name: "barrel", sideEffects: false }),
    "packages/barrel/index.js":
      'export { helper } from "./helper.js";\nexport * from "./hook.js";\n',
    "packages/barrel/helper.js": 'export const helper = () => "helper";\n',
    "packages/barrel/other.js": 'export const helper = () => "other";\n',
    "packages/barrel/hook.js": HOOK,
    "page.ts":
      'import { helper } from "./packages/barrel/index.js";\nexport const value = helper();\n',
  };

  it("transforms the importer again when a barrel it followed changes", async () => {
    const app = setup(linked);
    const runOnce = () => run(app, "page.ts", { options: options(true) });
    expect((await runOnce()).relative()["page.ts"]).toBe("transform");
    expect((await runOnce()).relative()["page.ts"]).toBe("disk");
    fs.writeFileSync(
      app.file("packages/barrel/index.js"),
      'export { helper } from "./other.js";\nexport * from "./hook.js";\n',
    );
    const changed = await runOnce();
    expect(changed.relative()["page.ts"]).toBe("transform");
    expect(changed.codes.get(app.file("page.ts"))).toContain("/packages/barrel/other.js");
  });

  it("transforms the importer again when the barrel's package.json changes", async () => {
    const app = setup(linked);
    const runOnce = () => run(app, "page.ts", { options: options(true) });
    await runOnce();
    fs.writeFileSync(
      app.file("packages/barrel/package.json"),
      JSON.stringify({ name: "barrel", sideEffects: true }),
    );
    const changed = await runOnce();
    expect(changed.relative()["page.ts"]).toBe("transform");
    expect(changed.codes.get(app.file("page.ts"))).toContain(
      '__vite_ssr_import__("/packages/barrel/index.js"',
    );
  });

  it("invalidates the importer when a barrel it followed changes during a run", async () => {
    const app = setup(linked);
    const started = await startModules(app, [], options(true));
    cleanups.push(started.close);
    await started.modules.fetchModule(started.url("page.ts"), null, {});
    started.modules.invalidateFile(app.file("packages/barrel/index.js"));
    expect(started.modules.getInvalidations(0).ids).toContain(app.file("page.ts"));
    expect(started.modules.filesReading(app.file("packages/barrel/index.js"))).toEqual([
      app.file("page.ts"),
    ]);
  });
});

type ExportForm = {
  code: (index: number, name: string, imported: string) => string;
  read: (
    index: number,
    name: string,
    imported: string,
  ) => { local?: string; reexport?: [string, unknown]; star?: string };
};

function moduleName(name: string) {
  return /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(name) ? name : JSON.stringify(name);
}

const EXPORT_FORMS: ExportForm[] = [
  {
    code: (index) => `export const v${index} = ${index};`,
    read: (index) => ({ local: `v${index}` }),
  },
  {
    code: (index, name) =>
      `const v${index} = ${index};\nexport { v${index} as ${moduleName(name)} };`,
    read: (_, name) => ({ local: name }),
  },
  {
    code: (index, name, imported) =>
      `export { ${moduleName(imported)} as ${moduleName(name)} } from "./m${index}.js";`,
    read: (index, name, imported) => ({
      reexport: [name, { source: `./m${index}.js`, imported }],
    }),
  },
  {
    code: (index, name, imported) =>
      `import { ${moduleName(imported)} as v${index} } from "./m${index}.js";\nexport { v${index} as ${moduleName(name)} };`,
    read: (index, name, imported) => ({
      reexport: [name, { source: `./m${index}.js`, imported }],
    }),
  },
  {
    code: (index, name) => `export * as ${moduleName(name)} from "./m${index}.js";`,
    read: (_, name) => ({ reexport: [name, "namespace"] }),
  },
  {
    code: (index, name) =>
      `import * as v${index} from "./m${index}.js";\nexport { v${index} as ${moduleName(name)} };`,
    read: (_, name) => ({ reexport: [name, "namespace"] }),
  },
  {
    code: (index) => `export * from "./m${index}.js";`,
    read: (index) => ({ star: `./m${index}.js` }),
  },
  {
    code: (index) => `export type { T${index} } from "./m${index}.js";`,
    read: () => ({}),
  },
];

// Export names may be any IdentifierName or, since ES2022, any well-formed string. Names such as v0 are left to the
// declarations, which would otherwise export a name twice
const exportName = fc
  .oneof(fc.stringMatching(/^[A-Za-z_$][\w$]{0,8}$/), fc.string({ minLength: 1, unit: "grapheme" }))
  .filter((name) => !/^v\d+$/.test(name));

describe("reading the exports of a barrel", () => {
  it("finds each export of a module with where it comes from", () => {
    const exports = fc.uniqueArray(
      fc.tuple(exportName, fc.nat(EXPORT_FORMS.length - 1), exportName),
      {
        selector: ([name]) => name,
        minLength: 1,
        maxLength: 8,
      },
    );
    fc.assert(
      fc.property(exports, (generated) => {
        const code = generated
          .map(([name, form, imported], index) => EXPORT_FORMS[form].code(index, name, imported))
          .join("\n");
        const read = generated.map(([name, form, imported], index) =>
          EXPORT_FORMS[form].read(index, name, imported),
        );
        expect(readExports(code, "/barrel/index.ts")).toEqual({
          local: new Set(read.flatMap((entry) => (entry.local === undefined ? [] : [entry.local]))),
          reexports: new Map(read.flatMap((entry) => (entry.reexport ? [entry.reexport] : []))),
          stars: read.flatMap((entry) => (entry.star === undefined ? [] : [entry.star])),
          boundary: false,
        });
      }),
    );
  });
});
