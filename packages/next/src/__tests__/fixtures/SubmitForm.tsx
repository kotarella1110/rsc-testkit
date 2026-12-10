"use client";
import { useFormStatus } from "react-dom";

function SubmitButton() {
  const { pending } = useFormStatus();
  return <button>{pending ? "Sending" : "Send"}</button>;
}

export function SubmitForm({ action }: { action: (form: FormData) => Promise<void> }) {
  return (
    <form action={action}>
      <input name="text" aria-label="text" defaultValue="hello" />
      <SubmitButton />
    </form>
  );
}
