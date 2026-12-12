"use client";
import { useState, useTransition } from "react";

export function StreamedActionButton({
  label,
  action,
}: {
  label: string;
  action: () => Promise<{ streamed: Promise<string> }>;
}) {
  const [, startTransition] = useTransition();
  const [result, setResult] = useState("");
  return (
    <>
      <button
        onClick={() =>
          startTransition(async () => {
            const { streamed } = await action();
            setResult(await streamed);
          })
        }
      >
        {label}
      </button>
      {result && <output aria-label={label}>{result}</output>}
    </>
  );
}
