// The rsc side and the test side run in the same process, so the count is shared through globalThis
const g = globalThis as { [key: symbol]: { version: number } | undefined };
export const cacheSource = (g[Symbol.for("rsc-testkit.test.cacheSource")] ??= { version: 0 });
