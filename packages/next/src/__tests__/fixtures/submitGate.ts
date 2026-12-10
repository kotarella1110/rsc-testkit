// The rsc side and the test side run in the same process, so the gate is shared through globalThis
type Gate = { submitted: string[]; release?: () => void };
const g = globalThis as { [key: symbol]: Gate | undefined };
export const submitGate = (g[Symbol.for("rsc-testkit.test.submitGate")] ??= { submitted: [] });
