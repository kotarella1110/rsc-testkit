import path from "node:path";
import { searchForWorkspaceRoot } from "vite";
import type { TestProject, Vitest } from "vitest/node";

// Everything that relies on unexported internals of Vitest (the root server's watcher, mutating the resolved config, default directories) lives here

// Vitest decides reruns from the root server's watcher; the per-project watchers do not report changes
export function onWatchedFileChange(project: TestProject, listener: (file: string) => void) {
  const watcher = project.vitest.vite.watcher;
  watcher.on("change", listener);
  watcher.on("unlink", listener);
}

function testFilesImporting(vitest: Vitest, file: string) {
  const testFiles = new Set<string>();
  for (const project of vitest.projects) {
    for (const environment of Object.values(project.vite.environments)) {
      const queue = [...(environment.moduleGraph.getModulesByFile(file) ?? [])];
      const seen = new Set(queue);
      while (queue.length > 0) {
        const mod = queue.pop()!;
        if (mod.file && vitest.getModuleSpecifications(mod.file).length > 0)
          testFiles.add(mod.file);
        for (const importer of mod.importers) {
          if (!seen.has(importer)) {
            seen.add(importer);
            queue.push(importer);
          }
        }
      }
    }
  }
  return testFiles;
}

// watchTriggerPatterns can only be set in the root config, so the project's entry goes straight into Vitest's resolved config.
// Returning an array makes Vitest skip its own dependency tracking, so the test files that import the file on the Vitest side are added too
export function addWatchTrigger(project: TestProject, testFilesUsing: (file: string) => string[]) {
  const vitest = project.vitest;
  (vitest.config.watchTriggerPatterns ??= []).push({
    pattern: /./,
    testsToRun: (file) => {
      const testFiles = testFilesUsing(file);
      if (testFiles.length === 0) return undefined;
      return [...new Set([...testFiles, ...testFilesImporting(vitest, file)])];
    },
  });
}

// The default fsModuleCachePath is decided inside Vitest and does not appear in the resolved config
export function fsModuleCacheRoot(project: TestProject) {
  return (
    project.config.fsModuleCachePath ||
    project.vitest.config.fsModuleCachePath ||
    path.join(
      searchForWorkspaceRoot(project.vitest.vite.config.root),
      "node_modules",
      ".vitest-cache",
    )
  );
}
