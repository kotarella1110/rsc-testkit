"use client";

import { useState, type ReactNode } from "react";

export function Accordion({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <section>
      <button aria-expanded={open} onClick={() => setOpen(!open)}>
        {title}
      </button>
      <div hidden={!open}>{children}</div>
    </section>
  );
}
