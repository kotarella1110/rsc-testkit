import type { ActionResult, RscCall } from "@rsc-testkit/react/adapter";
import { renderAfterActionLog, requestLog, sessionLog } from "./requestLog.ts";

export async function wrapRequest<T>(request: unknown, next: () => Promise<T>, call: RscCall) {
  requestLog.push((request as { label?: string } | undefined)?.label ?? "none");
  sessionLog.push(call);
  return next();
}

export function onError(error: unknown) {
  if (error instanceof Error && error.message.startsWith("EXPOSED:"))
    return `exposed:${error.message.slice(8)}`;
  return undefined;
}

export function prepareRenderAfterAction(result: ActionResult, call: RscCall) {
  renderAfterActionLog.push(call);
  if (result.returnValue === "no-refresh") return false;
  return <T>(render: () => T) => render();
}
