"use client";

import { useActionState } from "react";
import { postMessage } from "./actions.ts";
import { SubmitButton } from "./SubmitButton.tsx";

export function MessageForm() {
  const [status, formAction] = useActionState(postMessage, "");
  return (
    <form action={formAction}>
      <label>
        Message
        <input name="text" />
      </label>
      <SubmitButton />
      {status && <p role="status">{status}</p>}
    </form>
  );
}
