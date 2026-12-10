"use client";

import { useSelectedLayoutSegment } from "next/navigation";

export function SectionTabs() {
  const segment = useSelectedLayoutSegment();
  return <p>Section: {segment ?? "index"}</p>;
}
