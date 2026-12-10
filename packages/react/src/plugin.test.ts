import type { Plugin } from "vite";
import { describe, expect, it } from "vitest";
import { rscTestkit } from "./plugin.ts";

type TestConfig = { test?: { server?: { deps?: { inline?: (string | RegExp)[] | true } } } };

function applyConfig(config: TestConfig) {
  const plugin = rscTestkit()[0] as Plugin;
  (plugin.config as (config: TestConfig) => void)(config);
  return config.test?.server?.deps?.inline;
}

describe("rscTestkit config", () => {
  it("inlines the package so its dynamic imports go through Vite when installed in node_modules", () => {
    expect(applyConfig({})).toEqual(["@rsc-testkit/react"]);
  });

  it("keeps the inline entries of the user config", () => {
    expect(applyConfig({ test: { server: { deps: { inline: ["other"] } } } })).toEqual([
      "other",
      "@rsc-testkit/react",
    ]);
  });

  it("keeps inline: true", () => {
    expect(applyConfig({ test: { server: { deps: { inline: true } } } })).toBe(true);
  });
});
