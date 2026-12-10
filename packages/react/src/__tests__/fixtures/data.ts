import { cache } from "react";

let calls = 0;
export const getCount = cache(async (key: string) => {
  calls += 1;
  await new Promise((r) => setTimeout(r, 5));
  return { key, value: 41, calls };
});
