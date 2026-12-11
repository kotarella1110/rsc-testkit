import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { asyncStorageInstanceExport } from "./asyncStorageInstances.ts";

const require = createRequire(import.meta.url);

// Fails when an upgrade of Next.js changes the internals the adapter relies on
describe("Next.js internals", () => {
  test("each module holding one of Next's AsyncLocalStorage instances exports it under the name of the file, which the rsc side is given on Next.js 16.3", () => {
    const dir = path.dirname(
      require.resolve("next/dist/server/app-render/work-unit-async-storage-instance.js"),
    );
    const files = fs.readdirSync(dir).filter((file) => file.endsWith("-async-storage-instance.js"));
    expect(files).toContain("work-unit-async-storage-instance.js");
    for (const file of files) {
      const instance = asyncStorageInstanceExport(path.join(dir, file));
      expect(instance).toBeDefined();
      expect(require(instance!.file)).toHaveProperty([instance!.name]);
    }
  });
});
