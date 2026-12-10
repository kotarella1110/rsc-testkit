import { describe, expect, it } from "vitest";
import { combineAdapters } from "./adapters.ts";

describe("adapter paths", () => {
  it("accepts absolute paths", () => {
    const combined = combineAdapters([
      {
        name: "ok",
        server: { setup: "/a/server.ts", modules: { x: "/a/x.ts" } },
        client: { setup: "/a/client.ts" },
      },
    ]);
    expect(combined.serverSetups).toEqual(["/a/server.ts"]);
  });

  it.each([
    ["server.setup", { server: { setup: "./server.ts" } }],
    ["client.setup", { client: { setup: "client.ts" } }],
    ['server.modules["x"]', { server: { modules: { x: "./x.ts" } } }],
  ])("throws when %s is relative", (key, fields) => {
    expect(() => combineAdapters([{ name: "bad", ...fields }])).toThrow(
      `The ${key} path of the "bad" adapter must be absolute`,
    );
  });
});
