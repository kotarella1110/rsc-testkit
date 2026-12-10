"use client";

import { rename } from "./profileActions.ts";

export function RenameForm() {
  return (
    <form action={rename}>
      <label>
        Name
        <input name="name" />
      </label>
      <button>Rename</button>
    </form>
  );
}
