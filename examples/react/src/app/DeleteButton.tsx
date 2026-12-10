"use client";

import { remove } from "./actions.ts";

export function DeleteButton({ id }: { id: number }) {
  return (
    <button aria-label={`Delete message ${id}`} onClick={() => remove(id)}>
      Delete
    </button>
  );
}
