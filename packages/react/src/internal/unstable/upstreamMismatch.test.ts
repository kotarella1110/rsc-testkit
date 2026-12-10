import { describe, expect, it } from "vitest";
import { createInvoke } from "./moduleRunner.ts";
import { clientReferenceToSpecifier } from "./pluginRsc.ts";
import { onModuleGraphInvalidation } from "./viteServer.ts";
import { versions } from "../../__tests__/versions.ts";

describe("errors when an upstream convention changes", () => {
  it("names plugin-rsc and pluginRsc.ts for an unknown client reference key", () => {
    expect(() => clientReferenceToSpecifier("/@id/__x00__virtual:vite-rsc/new-proxy/pkg")).toThrow(
      `[@rsc-testkit/react] @vitejs/plugin-rsc@${versions.pluginRsc} no longer matches the client reference key "/@id/__x00__virtual:vite-rsc/new-proxy/pkg". Review src/internal/unstable/pluginRsc.ts.`,
    );
  });

  it("names vite and moduleRunner.ts for an unknown transport invoke", async () => {
    const invoke = createInvoke({
      fetchModule: () => Promise.reject(new Error("unused")),
      getBuiltins: () => Promise.resolve([]),
    });
    const response = (await invoke({ data: { name: "newRequest", data: [] } })) as {
      error?: Error;
    };
    expect(response.error?.message).toBe(
      `[@rsc-testkit/react] vite@${versions.vite} no longer matches the transport invoke "newRequest". Review src/internal/unstable/moduleRunner.ts.`,
    );
  });

  it("names vite and viteServer.ts when the module graph lacks the wrapped methods", () => {
    expect(() =>
      onModuleGraphInvalidation({} as never, { module: () => {}, all: () => {} }),
    ).toThrow(
      `vite@${versions.vite} no longer matches the invalidateModule and invalidateAll methods`,
    );
  });

  it("keeps the ids of app files", () => {
    expect(clientReferenceToSpecifier("/src/Counter.tsx")).toBe("/src/Counter.tsx");
  });
});
