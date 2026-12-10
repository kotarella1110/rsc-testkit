import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createVitest, type Vitest } from "vitest/node";
import { fsModuleCacheRoot } from "./vitest.ts";
import { createApp } from "../../__tests__/helpers.ts";
import { versions } from "../../__tests__/versions.ts";

const packageRoot = path.resolve(import.meta.dirname, "../../..");
const plugin = path.join(packageRoot, "src/plugin.ts");

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).toReversed()) await cleanup();
});

// A project of its own with a pnpm-workspace.yaml, so Vitest's default cache directory lands inside it
function project(fsModuleCache: boolean) {
  const app = createApp();
  cleanups.push(app.remove);
  const files: Record<string, string> = {
    "pnpm-workspace.yaml": "packages: []\n",
    "vitest.config.mts": `import { defineConfig } from "vitest/config";
import { rscTestkit } from ${JSON.stringify(plugin)};

export default defineConfig({
  plugins: [rscTestkit()],
  // The workspace marker makes this directory the workspace root, so allow the sources of the package too
  server: { fs: { allow: [import.meta.dirname, ${JSON.stringify(packageRoot)}] } },
  test: { environment: "jsdom", include: ["*.test.tsx"], fsModuleCache: ${fsModuleCache} },
});
`,
    "serverOnly.ts": 'export const serverOnly = "server only";\n',
    "shared.ts": 'export const shared = "shared";\n',
    "ServerPage.tsx": `import { serverOnly } from "./serverOnly.ts";
import { shared } from "./shared.ts";

export function ServerPage() {
  return <p>{serverOnly} {shared}</p>;
}
`,
    "server.test.tsx": `import { expect, test } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { ServerPage } from "./ServerPage.tsx" with { env: "react-server" };

test("renders", async () => {
  await renderServer(<ServerPage />);
  expect(screen.getByText("server only shared")).toBeTruthy();
});
`,
    "client.test.tsx": `import { expect, test } from "vitest";
import { shared } from "./shared.ts";

test("reads", () => {
  expect(shared).toBe("shared");
});
`,
  };
  for (const [name, code] of Object.entries(files)) fs.writeFileSync(app.file(name), code);
  return app;
}

async function start(root: string, watch: boolean) {
  const vitest = await createVitest(
    "test",
    { root, config: path.join(root, "vitest.config.mts"), watch, reporters: [] },
    {
      resolve: {
        alias: [
          { find: /^@rsc-testkit\/react$/, replacement: path.resolve(plugin, "../index.tsx") },
        ],
      },
    },
  );
  cleanups.push(() => vitest.close());
  await vitest.start();
  return vitest;
}

function rerunsOf(vitest: Vitest) {
  const reruns: string[][] = [];
  vitest.onTestsRerun((specifications) => {
    reruns.push(
      specifications.map((specification) => path.basename(specification.moduleId)).toSorted(),
    );
  });
  return reruns;
}

const v = versions.vitest;

describe(`[vitest ${v}] reruns from the root watcher → unstable/vitest.ts (onWatchedFileChange, addWatchTrigger)`, () => {
  it("reruns the test that reads a file only on the server, and every test that reads a file on both sides", async () => {
    const app = project(false);
    const vitest = await start(app.root, true);
    expect(vitest.state.getCountOfFailedTests()).toBe(0);
    const reruns = rerunsOf(vitest);

    vitest.vite.watcher.emit("change", app.file("serverOnly.ts"));
    await vi.waitFor(() => expect(reruns).toEqual([["server.test.tsx"]]), { timeout: 30_000 });
    await vitest.waitForTestRunEnd();

    vitest.vite.watcher.emit("change", app.file("shared.ts"));
    await vi.waitFor(() => expect(reruns.at(-1)).toEqual(["client.test.tsx", "server.test.tsx"]), {
      timeout: 30_000,
    });
    await vitest.waitForTestRunEnd();
  });
});

describe(`[vitest ${v}] default fsModuleCache directory → unstable/vitest.ts (fsModuleCacheRoot)`, () => {
  it("puts the rsc-testkit cache next to Vitest's own cache", async () => {
    const app = project(true);
    const vitest = await start(app.root, false);
    expect(vitest.state.getCountOfFailedTests()).toBe(0);
    const root = fsModuleCacheRoot(vitest.projects[0]);
    await vitest.close();
    const entries = fs.readdirSync(root);
    expect(entries).toContain("rsc-testkit");
    expect(entries.filter((entry) => entry !== "rsc-testkit").length).toBeGreaterThan(0);
  });
});
