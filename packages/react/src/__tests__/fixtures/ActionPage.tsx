import { store } from "./store.ts";
import { ActionButton } from "./ActionButton.tsx";
import { MessageForm } from "./MessageForm.tsx";

export async function ActionPage() {
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- Inline Server Actions are what this fixture exercises
  async function increment(by: number) {
    "use server";
    store.count += by;
    return store.count;
  }
  return (
    <main>
      <p>server count: {store.count}</p>
      <ul>
        {store.messages.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
      <ActionButton increment={increment} />
      <MessageForm />
    </main>
  );
}
