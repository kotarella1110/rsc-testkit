"use client";
import { useState, useTransition } from "react";

export function ActionButton({ label, action }: { label: string; action: () => Promise<string> }) {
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
              const { name, status, type, handled } = error as Error & {
                status?: number;
                type?: string;
                handled?: boolean;
              };
              setResult([name, status, type, handled && "handled"].filter(Boolean).join(" "));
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
