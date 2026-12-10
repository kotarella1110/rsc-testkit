"use client";

import { useState } from "react";

export function ClientLabel({ label }: { label: string }) {
  const [clicks, setClicks] = useState(0);
  return (
    <button type="button" onClick={() => setClicks(clicks + 1)}>
      {label} clicked {clicks}
    </button>
  );
}
