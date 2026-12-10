import { getRequestContext } from "@rsc-testkit/react/server";

export async function getTheme() {
  return getRequestContext()?.theme ?? "none";
}
