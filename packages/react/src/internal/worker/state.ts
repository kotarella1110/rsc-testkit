import { inject } from "vitest";
import type { ModuleRunner } from "vite/module-runner";
import { GLOBAL_STATE, PACKAGE_NAME, PROVIDE_KEY } from "../shared/constants.ts";
import type { ProvidedState, ServerHooks } from "../shared/types.ts";
import { idToUrl as toUrl } from "../unstable/viteIds.ts";
import { connectToRelay, type RelayConnection } from "./connection.ts";
import type { FetchAhead } from "./fetchAhead.ts";
import type { ActiveMock, MockRecord } from "./mocks.ts";

// Loaded once per unit of server module evaluation (a test file by default)
export type Unit = {
  entry: typeof import("../rsc/entry.ts");
  hooks: ServerHooks;
};

export type WorkerState = {
  connection?: Promise<RelayConnection>;
  runner?: ModuleRunner;
  unit?: Promise<Unit>;
  mockRecords: MockRecord[];
  activeMocks: Map<string, ActiveMock>;
  previousMockIds: Set<string>;
  // Added to mock module ids so each unit evaluates them as new modules
  generation: number;
  urlToId: Map<string, Promise<string | null>>;
  testFile?: string;
  usedFiles: Set<string>;
  // renderServer() calls of the current test. The end of each test abandons them, with their refreshes and Actions
  pendingRenders: Set<{ abandoned: boolean }>;
  // Set when the test file imports @rsc-testkit/react
  serverComponentsRequested?: boolean;
  invalidationVersion?: number;
  ahead?: FetchAhead;
  mockExports?: (id: string) => Promise<Record<string, unknown>>;
};

// With isolate: false this module can be re-evaluated per file, so the connection and the runner live on globalThis
const g = globalThis as unknown as { [GLOBAL_STATE]?: WorkerState };
export const state: WorkerState = (g[GLOBAL_STATE] ??= {
  mockRecords: [],
  activeMocks: new Map(),
  previousMockIds: new Set(),
  generation: 0,
  urlToId: new Map(),
  usedFiles: new Set(),
  pendingRenders: new Set(),
});

export function getProvided(): ProvidedState {
  const provided = inject(PROVIDE_KEY as never) as ProvidedState | undefined;
  if (!provided)
    throw new Error(
      `[${PACKAGE_NAME}] rscTestkit() is not in the plugins of the Vitest config. Add rscTestkit() from ${PACKAGE_NAME}/plugin.`,
    );
  return provided;
}

export function idToUrl(id: string) {
  return toUrl(id, getProvided().root);
}

export function getConnection() {
  state.connection ??= connectToRelay(getProvided().socketPath).catch((error) => {
    state.connection = undefined;
    throw error;
  });
  return state.connection;
}

export function stripQuery(id: string) {
  return id.split("?")[0];
}
