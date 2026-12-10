import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getPluginApi } from "@vitejs/plugin-rsc";
import { afterEach, describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { createRscServer } from "../main/rscServer.ts";
import { clientReferenceToSpecifier, STATEFUL_TRANSFORM_MARKERS } from "./pluginRsc.ts";
import { serverReferenceKey } from "./pluginRscManager.ts";
import { idToUrl } from "./viteIds.ts";
import {
  createApp,
  intersectionObserverAsSource,
  serverBase,
  startModules,
} from "../../__tests__/helpers.ts";
import { ViteRscPage } from "./__fixtures__/ViteRscPage.tsx" with { env: "react-server" };
import { packageDirOf, versions } from "../../__tests__/versions.ts";

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
});

function app(files: Record<string, string>) {
  const created = createApp();
  cleanups.push(created.remove);
  for (const [name, code] of Object.entries(files)) fs.writeFileSync(created.file(name), code);
  return created;
}

const v = versions.pluginRsc;

describe(`[@vitejs/plugin-rsc ${v}] client reference keys map back to importable specifiers → unstable/pluginRsc.ts`, () => {
  it("turns every client reference key into the package name or the Vite URL of the file", async () => {
    const target = app({
      "client.tsx": '"use client";\nexport function Client() { return null; }\n',
      "page.tsx":
        'import { Client } from "./client.tsx";\nimport { InView } from "react-intersection-observer";\nexport const parts = [Client, InView];\n',
    });
    const server = await createRscServer(serverBase(target.root), intersectionObserverAsSource);
    cleanups.push(() => server.close());
    const environment = server.environments.rsc;
    const page = await environment.transformRequest(idToUrl(target.file("page.tsx"), target.root));
    await Promise.all((page?.deps ?? []).map((dep) => environment.transformRequest(dep)));

    const metas = Object.values(getPluginApi(server.config)!.manager.clientReferenceMetaMap);
    expect(
      metas.map((meta) => meta.packageSource ?? path.basename(meta.importId)).toSorted(),
    ).toEqual(["client.tsx", "react-intersection-observer"]);
    const resolvable = metas.map((meta) => {
      const specifier = clientReferenceToSpecifier(meta.referenceKey);
      return meta.packageSource
        ? specifier === meta.packageSource
        : fs.existsSync(path.join(target.root, specifier));
    });
    expect(resolvable).toEqual([true, true]);
  });
});

describe(`[@vitejs/plugin-rsc ${v}] transforms that write plugin state → unstable/pluginRsc.ts (STATEFUL_TRANSFORM_MARKERS)`, () => {
  // The same from @vitejs/plugin-rsc 0.5.36 through 0.5.41. A change means the markers that keep files out of the transform cache need a review
  const TRANSFORMING_PLUGINS = [
    "rsc:load-environment-module",
    "rsc:bootstrap-script-content",
    "rsc:vite-client-raw-import",
    "rsc:patch-react-server-dom-webpack",
    "rsc:use-client",
    "rsc:use-server",
    "rsc:import-environment",
    "rsc:rsc-css-export-transform",
    "rsc:rsc-css-self-accept",
    "rsc:importer-resources",
    "rsc:validate-imports",
    "rsc:inject-async-local-storage",
  ];

  it("has the same plugin-rsc transforms in the rsc environment", async () => {
    const target = app({});
    const server = await createRscServer(serverBase(target.root), {});
    cleanups.push(() => server.close());
    const names = server.environments.rsc.plugins
      .filter((plugin) => plugin.name.startsWith("rsc:") && plugin.transform)
      .map((plugin) => plugin.name);
    expect(names).toEqual(TRANSFORMING_PLUGINS);
    expect(STATEFUL_TRANSFORM_MARKERS.length).toBeGreaterThan(0);
  });
});

describe(`[@vitejs/plugin-rsc ${v}] Server Action reference keys from the plugin manager → unstable/pluginRscManager.ts (serverReferenceKey)`, () => {
  it("gives the test side the key plugin-rsc registers for a file served through /@fs", async () => {
    const target = app({});
    const outside = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "rsc-testkit-outside-")));
    cleanups.push(() => fs.rmSync(outside, { recursive: true, force: true }));
    const file = path.join(outside, "action.ts");
    fs.writeFileSync(file, '"use server";\nexport async function act() { return "done"; }\n');
    const { modules } = await startModules(target);
    cleanups.push(() => modules.close());
    const url = idToUrl(file, target.root);
    expect(url.startsWith("/@fs/")).toBe(true);
    await modules.environment.transformRequest(url);

    const config = modules.environment.getTopLevelConfig();
    const references = getPluginApi(config)!.manager.serverReferences;
    const registered = [...references.metaMap.values()].find((meta) => meta.importId === file);
    expect(registered).toBeDefined();
    expect(serverReferenceKey(config, file)).toBe(registered!.referenceKey);
    expect(modules.serverReferenceKey(file)).toBe(registered!.referenceKey);
  });

  it("names the file to review when the plugin manager no longer resolves Server Action references", async () => {
    const target = app({});
    const server = await createRscServer(serverBase(target.root), {});
    cleanups.push(() => server.close());
    const manager = getPluginApi(server.config)!.manager as { serverReferences?: unknown };
    manager.serverReferences = undefined;

    expect(() => serverReferenceKey(server.config, target.file("action.ts"))).toThrow(
      `no longer matches the Server Action reference keys (manager.serverReferences.resolve). Review src/internal/unstable/pluginRscManager.ts.`,
    );
  });
});

describe(`[@vitejs/plugin-rsc ${v}] import.meta.viteRsc loads through the runner → unstable/pluginRsc.ts (setEnvironmentRunnerImport)`, () => {
  it("transforms import.meta.viteRsc.import into __VITE_ENVIRONMENT_RUNNER_IMPORT__", async () => {
    const target = app({
      "target.ts": 'export const value = "target";\n',
      "page.ts":
        'export const load = () => import.meta.viteRsc.import("./target.ts", { environment: "rsc" });\n',
    });
    const server = await createRscServer(serverBase(target.root), {});
    cleanups.push(() => server.close());
    const result = await server.environments.rsc.transformRequest(
      idToUrl(target.file("page.ts"), target.root),
    );
    expect(result?.code).toContain("__VITE_ENVIRONMENT_RUNNER_IMPORT__");
  });

  it("renders a component that loads a module with import.meta.viteRsc", async () => {
    await renderServer(<ViteRscPage />);
    expect(screen.getByText("loaded through import.meta.viteRsc")).toBeInTheDocument();
  });
});

describe(`[@vitejs/plugin-rsc ${v}] the bundled react-server-dom still needs webpack globals → unstable/pluginRscGlobals.ts`, () => {
  it("still references __webpack_require__ in the vendored react-server-dom", () => {
    const dir = path.join(packageDirOf("@vitejs/plugin-rsc"), "dist/vendor/react-server-dom/cjs");
    const files = fs.readdirSync(dir).filter((file) => file.endsWith(".js"));
    expect(files.length).toBeGreaterThan(0);
    // Once none of them do, pluginRscGlobals.ts can be removed
    expect(
      files.some((file) =>
        fs.readFileSync(path.join(dir, file), "utf8").includes("__webpack_require__"),
      ),
    ).toBe(true);
  });
});
