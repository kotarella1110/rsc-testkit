import "./internal/unstable/pluginRscGlobals.ts";
import { PACKAGE_NAME } from "./internal/shared/constants.ts";
import { registerMock, type MockFactory } from "./internal/worker/mocks.ts";
import "./internal/worker/injected.ts";
import { endUnit } from "./internal/worker/unit.ts";

export * from "@testing-library/react";
export { renderServer } from "./internal/worker/renderServer.tsx";
export type { RenderServerOptions, RenderServerResult } from "./internal/worker/renderServer.tsx";

// Adapters extend this with declare module
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface RequestContext {}

type ModuleFactory<T> = (importOriginal: () => Promise<T>) => Partial<T> | Promise<Partial<T>>;

// The transform replaces import() with a string. A Promise arriving here means the transform did not run
function toSpecifier(specifier: unknown, name: string) {
  if (typeof specifier !== "string") {
    throw new Error(
      `[${PACKAGE_NAME}] The import() passed to rsc.${name}() was not transformed. Write rsc.${name}(import("./x")) directly in the test file.`,
    );
  }
  return specifier;
}

// The transform appends the calling file as the last argument
function mock<T>(module: Promise<T>, factory: ModuleFactory<T>): void;
function mock(
  path: string,
  factory: (importOriginal: <T = Record<string, unknown>>() => Promise<T>) => unknown,
): void;
function mock(specifier: unknown, factory: unknown, importer?: unknown) {
  registerMock({
    specifier: toSpecifier(specifier, "mock"),
    importer: importer as string | undefined,
    factory: factory as MockFactory,
  });
}

function unmock(module: Promise<unknown> | string): void;
function unmock(specifier: unknown, importer?: unknown) {
  registerMock({
    specifier: toSpecifier(specifier, "unmock"),
    importer: importer as string | undefined,
    factory: null,
  });
}

export const rsc = {
  mock,
  unmock,
  resetModules() {
    endUnit();
  },
};
