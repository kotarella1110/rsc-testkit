"use client";

import { useState } from "react";
import { like } from "./actions.ts";

export function LikeButton({ id, likes }: { id: number; likes: number }) {
  const [count, setCount] = useState(likes);
  const [error, setError] = useState<string>();
  return (
    <>
      <button
        onClick={async () => {
          try {
            setCount(await like(id));
          } catch (caught) {
            setError((caught as Error).message);
          }
        }}
      >
        Like ({count})
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}
