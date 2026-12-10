import { createRequire } from "node:module";
import { cookies } from "next/headers";

export function NextRuntime() {
  const nodeCopy = createRequire(import.meta.url)("next/headers") as typeof import("next/headers");
  return <p>{cookies === nodeCopy.cookies ? "external" : "transformed"}</p>;
}
