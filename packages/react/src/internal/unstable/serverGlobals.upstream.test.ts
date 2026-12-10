// @vitest-environment node
import { Blob as NodeBlob, File as NodeFile } from "node:buffer";
import { expect, test } from "vitest";
import { builtinEnvironments } from "vitest/runtime";
import { runOnServer } from "../shared/serverScope.ts";
import { installServerGlobals, SERVER_GLOBAL_KEYS } from "./serverGlobals.ts";

const STILL_NODE_KEYS = ["fetch", "Response", "Headers"] as const;

function sameAs(values: Record<string, unknown>, keys: readonly string[]) {
  const g = globalThis as unknown as Record<string, unknown>;
  return Object.fromEntries(keys.map((key) => [key, g[key] === values[key]]));
}

test("gives the server side Node's FormData, File and Blob under Vitest's jsdom environment and leaves the teardown working", async () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const NodeFormData = globalThis.FormData;
  const node = Object.fromEntries(
    [...SERVER_GLOBAL_KEYS, ...STILL_NODE_KEYS].map((k) => [k, g[k]]),
  );
  const environment = await builtinEnvironments.jsdom.setup(globalThis, {});
  try {
    const jsdom = Object.fromEntries(SERVER_GLOBAL_KEYS.map((k) => [k, g[k]]));
    expect(sameAs(node, SERVER_GLOBAL_KEYS)).toEqual({ FormData: false, File: false, Blob: false });
    expect(sameAs(node, STILL_NODE_KEYS)).toEqual({ fetch: true, Response: true, Headers: true });

    await installServerGlobals();
    expect(Object.fromEntries(SERVER_GLOBAL_KEYS.map((k) => [k, g[k]]))).toEqual(jsdom);
    const onServer = await runOnServer(async () => {
      await Promise.resolve();
      return { FormData: globalThis.FormData, File: globalThis.File, Blob: globalThis.Blob };
    });
    expect(onServer).toEqual({ FormData: NodeFormData, File: NodeFile, Blob: NodeBlob });
  } finally {
    await environment.teardown(globalThis);
  }
  expect(sameAs(node, SERVER_GLOBAL_KEYS)).toEqual({ FormData: true, File: true, Blob: true });
});
