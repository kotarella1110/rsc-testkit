"use client";
import { useState, useTransition } from "react";

export function HookButton({ label, action }: { label: string; action: () => Promise<string> }) {
  const [, startTransition] = useTransition();
  const [result, setResult] = useState("");
  return (
    <>
      <button
        onClick={() =>
          startTransition(async () => {
            try {
              setResult(await action());
            } catch (error) {
              setResult(`${(error as Error).constructor.name}: ${(error as Error).message}`);
            }
          })
        }
      >
        {label}
      </button>
      {result && <output aria-label={label}>{result}</output>}
    </>
  );
}
