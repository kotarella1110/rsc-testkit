"use client";
import { useState, useTransition } from "react";

export function ActionButton({ increment }: { increment: (by: number) => Promise<number> }) {
  const [pending, startTransition] = useTransition();
  const [last, setLast] = useState<number>();
  return (
    <>
      <button
        disabled={pending}
        onClick={() => startTransition(async () => setLast(await increment(2)))}
      >
        increment
      </button>
      {last !== undefined && <output>returned: {last}</output>}
    </>
  );
}
