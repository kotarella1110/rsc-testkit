import { requestContextStorage } from "./internal/rsc/context.ts";
import type { RequestContext } from "./index.tsx";

export function getRequestContext(): RequestContext | undefined {
  return requestContextStorage.getStore() as RequestContext | undefined;
}
