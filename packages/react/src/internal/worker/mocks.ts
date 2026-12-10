import type { FetchResult } from "vite/module-runner";
import { ACTUAL_PREFIX, GLOBAL_STATE, MOCK_QUERY, PACKAGE_NAME } from "../shared/constants.ts";
import { exportAllCode } from "../unstable/moduleRunner.ts";
import type { RelayConnection } from "./connection.ts";
import { state, stripQuery } from "./state.ts";

export type MockFactory = (importOriginal: () => Promise<unknown>) => unknown;

export type MockRecord = {
  specifier: string;
  importer: string | undefined;
  // null means rsc.unmock
  factory: MockFactory | null;
};

export type ActiveMock = {
  id: string;
  factory: MockFactory;
  exports?: Promise<Record<string, unknown>>;
  // The URL and importer of the first mocked request, used by importOriginal to load the real module
  original?: [url: string, importer: string | undefined];
};

export function registerMock(record: MockRecord) {
  if (state.unit) {
    throw new Error(
      `[${PACKAGE_NAME}] rsc.${record.factory ? "mock" : "unmock"}(${JSON.stringify(record.specifier)}) was called after the first renderServer() in this file. Call rsc.resetModules() first.`,
    );
  }
  state.mockRecords.push(record);
}

export function clearMocks() {
  state.mockRecords = [];
}

export function isMockModule(id: string) {
  return id.includes(MOCK_QUERY);
}

// Returns the ids whose mock was added or removed since the previous unit
export async function activateMocks(connection: RelayConnection) {
  const mocks = new Map<string, ActiveMock>();
  for (const record of state.mockRecords) {
    const id = await connection.request("resolveId", record.specifier, record.importer ?? null);
    if (!id)
      throw new Error(
        `[${PACKAGE_NAME}] rsc.mock() could not resolve ${JSON.stringify(record.specifier)} from ${record.importer}. Check the path and that the module exists under the react-server condition.`,
      );
    const key = stripQuery(id);
    if (record.factory) mocks.set(key, { id: key, factory: record.factory });
    else mocks.delete(key);
  }
  const changed = new Set([...state.previousMockIds, ...mocks.keys()]);
  state.activeMocks = mocks;
  state.previousMockIds = new Set(mocks.keys());
  state.generation += 1;
  return changed;
}

export function findMock(id: string) {
  return state.activeMocks.get(stripQuery(id));
}

export function mockModule(
  mock: ActiveMock,
  url: string,
  importer: string | undefined,
): FetchResult {
  mock.original ??= [url, importer];
  return {
    code: exportAllCode(
      `globalThis[Symbol.for(${JSON.stringify(GLOBAL_STATE.description)})].mockExports(${JSON.stringify(mock.id)})`,
    ),
    id: `${mock.id}?${MOCK_QUERY}=${state.generation}`,
    url,
    file: null,
    invalidate: false,
  };
}

export function originalUrl(mock: ActiveMock) {
  return ACTUAL_PREFIX + JSON.stringify(mock.original);
}

export function parseOriginalUrl(url: string) {
  if (!url.startsWith(ACTUAL_PREFIX)) return undefined;
  return JSON.parse(url.slice(ACTUAL_PREFIX.length)) as [url: string, importer: string | undefined];
}

export function exposeMockExports(importModule: (url: string) => Promise<unknown>) {
  state.mockExports = (id) => {
    const mock = state.activeMocks.get(id);
    if (!mock)
      throw new Error(
        `[${PACKAGE_NAME}] No rsc.mock() factory is registered for ${id}. Call rsc.resetModules() after changing mocks.`,
      );
    mock.exports ??= (async () => {
      const result = await mock.factory(() => importModule(originalUrl(mock)));
      if (!result || typeof result !== "object") {
        throw new Error(
          `[${PACKAGE_NAME}] The rsc.mock() factory for ${id} did not return an object. Return an object of the module exports.`,
        );
      }
      return result as Record<string, unknown>;
    })();
    return mock.exports;
  };
}
