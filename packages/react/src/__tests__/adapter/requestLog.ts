import type { RscCall } from "@rsc-testkit/react/adapter";

// The rsc side and the test side run in the same process, so the log is shared through globalThis
function shared<T>(name: string): T[] {
  const g = globalThis as { [key: symbol]: T[] | undefined };
  return (g[Symbol.for(`rsc-testkit.test.${name}`)] ??= []);
}

export const requestLog = shared<string>("requestLog");
export const sessionLog = shared<RscCall>("sessionLog");
export const renderAfterActionLog = shared<RscCall>("renderAfterActionLog");
