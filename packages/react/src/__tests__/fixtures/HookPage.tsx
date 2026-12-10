import { store } from "./store.ts";
import { HookButton } from "./HookButton.tsx";

export async function HookPage() {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Inline Server Actions are what this fixture exercises
  async function noRefresh() {
    "use server";
    store.count += 1;
    return "no-refresh";
  }
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Inline Server Actions are what this fixture exercises
  async function refreshed() {
    "use server";
    store.count += 1;
    return "refreshed";
  }
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Inline Server Actions are what this fixture exercises
  async function exposed(): Promise<string> {
    "use server";
    throw new Error("EXPOSED:action");
  }
  return (
    <main>
      <p>server count: {store.count}</p>
      <HookButton label="no refresh" action={noRefresh} />
      <HookButton label="refresh" action={refreshed} />
      <HookButton label="exposed" action={exposed} />
    </main>
  );
}
