// The rsc side and the test side run in the same process, so the log is shared through globalThis
const g = globalThis as { [key: symbol]: string[] | undefined };
export const afterLog = (g[Symbol.for("rsc-testkit.test.afterLog")] ??= []);
