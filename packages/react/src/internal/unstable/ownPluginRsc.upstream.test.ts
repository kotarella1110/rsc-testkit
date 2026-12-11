import fs from "node:fs";
import path from "node:path";
import { createServer } from "vite";
import { afterEach, describe, expect, it } from "vitest";
import { clientPlugins } from "../main/clientTransforms.ts";
import { createRscServer } from "../main/rscServer.ts";
import { createApp } from "../../__tests__/helpers.ts";
import { pluginRscDir, versions } from "../../__tests__/versions.ts";

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
});

const SPECIFIERS = ["@vitejs/plugin-rsc/rsc", "@vitejs/plugin-rsc/react/browser"];

// A project with its own plugin-rsc, as a Vite RSC app has, at another version than the one this package depends on.
// It exports only the runtime the tests resolve, so pre-bundling plugin-rsc's vendored react-server-dom from it fails
function appWithItsOwnPluginRsc() {
  const app = createApp();
  cleanups.push(app.remove);
  const dir = app.file("node_modules/@vitejs/plugin-rsc");
  fs.mkdirSync(path.join(dir, "react"), { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({
      name: "@vitejs/plugin-rsc",
      version: "0.0.0-app",
      type: "module",
      exports: { "./rsc": "./rsc.js", "./react/browser": "./react/browser.js" },
    }),
  );
  fs.writeFileSync(path.join(dir, "rsc.js"), "export {};\n");
  fs.writeFileSync(path.join(dir, "react/browser.js"), "export {};\n");
  return { ...app, appCopy: fs.realpathSync(dir) };
}

describe(`[@vitejs/plugin-rsc ${versions.pluginRsc}] imports of plugin-rsc resolve to the copy this package depends on, not the project's → unstable/ownPluginRsc.ts`, () => {
  const ownCopy = `${pluginRscDir()}${path.sep}`;

  it("on the test side, including the runtime that the client transforms import", async () => {
    const app = appWithItsOwnPluginRsc();
    const server = await createServer({
      root: app.root,
      configFile: false,
      logLevel: "silent",
      cacheDir: path.join(app.root, ".vite"),
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      // Pre-bundling would answer with an id under the cache directory instead of the resolved file
      optimizeDeps: { noDiscovery: true, include: [] },
      plugins: clientPlugins(async () => ""),
    });
    cleanups.push(() => server.close());
    const page = app.file("page.ts");
    for (const specifier of SPECIFIERS) {
      const resolved = await server.environments.client.pluginContainer.resolveId(specifier, page);
      expect(fs.realpathSync(resolved!.id.split("?")[0])).toContain(ownCopy);
    }
  });

  it("on the rsc side, including the react-server-dom that plugin-rsc pre-bundles", async () => {
    const app = appWithItsOwnPluginRsc();
    const server = await createRscServer(
      {
        root: app.root,
        mode: "test",
        cacheDir: path.join(app.root, ".vite"),
        envDir: app.root,
        envPrefix: undefined,
        alias: [],
        define: {},
        jsx: undefined,
      },
      {},
    );
    cleanups.push(() => server.close());
    const page = app.file("page.ts");
    for (const specifier of SPECIFIERS) {
      const resolved = await server.environments.rsc.pluginContainer.resolveId(specifier, page);
      const file = fs.realpathSync(resolved!.id.replace(/^file:\/\//, "").split("?")[0]);
      expect(file).toContain(ownCopy);
      expect(file).not.toContain(app.appCopy);
    }
  });
});
