"use client";

import { track } from "./analytics.ts";

export function ShareButton({ slug }: { slug: string }) {
  return <button onClick={() => track(`share:${slug}`)}>Share</button>;
}
