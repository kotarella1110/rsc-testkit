import { FS_NAME } from "../../constants.ts";
import { parseNextDigest } from "../../nextDigest.ts";
import { createIncrementalCache, type PreviewProps } from "./incrementalCache.ts";
import { getInternals } from "./serverModules.ts";

export type RequestLifecycle = {
  waitUntil: (promise: Promise<unknown>) => void;
  onClose: (callback: () => void) => void;
  onAfterTaskError: (error: unknown) => void;
};

export type NextRequestScope = {
  run<T>(callback: () => T): T;
  // Whether revalidatePath, revalidateTag, refresh or a cookie change happened
  revalidated(): boolean;
  // Wraps the render when the page is rendered in the same response after the Action
  prepareRenderAfterAction(result: {
    error?: unknown;
  }): Promise<(<T>(render: () => T) => T) | false>;
};

export type RequestConfig = {
  cacheLifeProfiles: Record<string, unknown>;
  authInterrupts: boolean;
  previewProps: PreviewProps;
};

export function createRequestScope({
  phase,
  url,
  headers,
  onUpdateCookies,
  lifecycle,
  config,
}: {
  phase: "render" | "action";
  url: { pathname: string; search: string };
  headers: Headers;
  onUpdateCookies: (setCookies: string[]) => void;
  lifecycle: RequestLifecycle;
  config: RequestConfig;
}): NextRequestScope {
  const next = getInternals();
  const workStore = next.createWorkStore({
    page: "/page",
    renderOpts: {
      cacheLifeProfiles: config.cacheLifeProfiles,
      staticPageGenerationTimeout: 60,
      incrementalCache: createIncrementalCache(config.previewProps, headers),
      cacheComponents: false,
      validationLevel: "warning",
      experimental: {
        isRoutePPREnabled: false,
        authInterrupts: config.authInterrupts,
        useCacheTimeout: 0,
        durableUseCacheEntries: false,
      },
      waitUntil: lifecycle.waitUntil,
      onClose: lifecycle.onClose,
      onAfterTaskError: lifecycle.onAfterTaskError,
    },
    buildId: FS_NAME,
    deploymentId: "",
    previouslyRevalidatedTags: [],
  });
  const requestStore = next.createRequestStore({
    phase,
    headers,
    onUpdateCookies,
    url,
    rootParams: {},
    implicitTags: { tags: [], expirationsByCacheKind: new Map() },
    resumeDataCache: null,
    previewProps: config.previewProps,
    isHmrRefresh: false,
    serverComponentsHmrCache: undefined,
    hmrRefreshHash: undefined,
    stagedFallbackParams: null,
  });
  workStore.isDraftMode = requestStore.draftMode.isEnabled;
  // From Next.js 16.5 this also applies, when the response closes, the revalidations made while the response streams
  function executeRevalidations() {
    return workStore.afterContext.executeRevalidations
      ? workStore.afterContext.executeRevalidations(workStore)
      : next.executeRevalidates(workStore);
  }
  function revalidated() {
    const kind = workStore.pathWasRevalidated;
    return kind !== undefined && kind !== next.ActionDidNotRevalidate;
  }
  return {
    run(callback) {
      const inRequest = () =>
        next.workAsyncStorage.run(workStore, () =>
          next.workUnitAsyncStorage.run(requestStore, callback),
        );
      // redirect() chooses push or replace depending on whether it runs inside an Action
      return phase === "action"
        ? next.actionAsyncStorage.run({ isAction: true }, inRequest)
        : inRequest();
    },
    revalidated,
    // Finish revalidation after moving to the render phase, in the same order as Next's action handler
    async prepareRenderAfterAction(result) {
      const threw = "error" in result;
      if (!threw && !revalidated()) {
        const pending = executeRevalidations();
        if (pending) lifecycle.waitUntil(pending);
        return false;
      }
      requestStore.phase = "render";
      // Let cookies() in the render see the cookies set or deleted by the Action
      next.synchronizeMutableCookies(requestStore);
      workStore.isDraftMode = requestStore.draftMode.isEnabled;
      await executeRevalidations();
      if (threw) {
        // redirect() does not render the current page. notFound() and similar errors do, and other errors only after a revalidation
        const digest = parseNextDigest(result.error);
        if (digest?.kind === "redirect") return false;
        if (digest?.kind !== "http" && !revalidated()) return false;
      }
      // redirect() during the render is not inside the Action (it replaces)
      return (render) => next.actionAsyncStorage.exit(render);
    },
  };
}
