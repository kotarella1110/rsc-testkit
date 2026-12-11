import { createRequire } from "node:module";

const { version } = createRequire(import.meta.url)("next/package.json") as { version: string };

// Assertions on what a Next.js release added, for the Next.js versions in the peer range that predate it
export function nextIsAtLeast(minimum: `${number}.${number}.${number}`) {
  const installed = version.split("-")[0].split(".").map(Number);
  const wanted = minimum.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (installed[i] !== wanted[i]) return installed[i] > wanted[i];
  return true;
}
