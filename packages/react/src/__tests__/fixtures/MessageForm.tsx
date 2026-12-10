"use client";
import { useActionState } from "react";
import { addMessage } from "./actions.ts";

export function MessageForm() {
  const [state, formAction] = useActionState(async (_: string, form: FormData) => {
    try {
      return `sent: ${await addMessage((form.get("text") as string | null) ?? "")}`;
    } catch (e) {
      return `error: ${(e as Error).message}`;
    }
  }, "");
  return (
    <form action={formAction}>
      <input name="text" aria-label="message" />
      <button>send</button>
      <p>{state}</p>
    </form>
  );
}
