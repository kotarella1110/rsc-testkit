import { AsyncLocalStorage } from "node:async_hooks";
import { createRequire } from "node:module";
import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";
import { PACKAGE_NAME } from "../../constants.ts";
import { installAsyncLocalStorage } from "../shared/asyncLocalStorage.ts";

// On the rsc side, next is a separate copy transformed by Vite. Next.js keeps the request stores (AsyncLocalStorage) on globalThis,
// so they are shared with this copy loaded through Node's require
const require = createRequire(import.meta.url);

type Internals = {
  workAsyncStorage: AsyncLocalStorage<object>;
  workUnitAsyncStorage: AsyncLocalStorage<object>;
  actionAsyncStorage: AsyncLocalStorage<object>;
  createWorkStore: (context: object) => WorkStore;
  createRequestStore: (inputs: object) => RequestStore;
  RequestCookies: new (headers: Headers) => {
    set(name: string, value: string): void;
    getAll(): { name: string; value: string }[];
  };
  ResponseCookies: new (headers: Headers) => { getAll(): ResponseCookie[] };
  ActionDidNotRevalidate: number;
  synchronizeMutableCookies: (requestStore: RequestStore) => void;
  executeRevalidates: (workStore: WorkStore) => Promise<void> | false;
  isRedirectError: (error: unknown) => boolean;
  isHTTPAccessFallbackError: (error: unknown) => boolean;
  getDraftModeProviderForCacheScope: (workStore: object, workUnitStore: object) => unknown;
};

type WorkStore = { pathWasRevalidated?: number; isDraftMode?: boolean };
type RequestStore = {
  phase: "render" | "action";
  draftMode: { isEnabled: boolean };
};

let internals: Internals | undefined;

function load(): Internals {
  installAsyncLocalStorage();
  const cookies = require("next/dist/compiled/@edge-runtime/cookies");
  const loaded: Internals = {
    workAsyncStorage: require("next/dist/server/app-render/work-async-storage.external")
      .workAsyncStorage,
    workUnitAsyncStorage: require("next/dist/server/app-render/work-unit-async-storage.external")
      .workUnitAsyncStorage,
    actionAsyncStorage: require("next/dist/server/app-render/action-async-storage.external")
      .actionAsyncStorage,
    createWorkStore: require("next/dist/server/async-storage/work-store").createWorkStore,
    createRequestStore: require("next/dist/server/async-storage/request-store").createRequestStore,
    RequestCookies: cookies.RequestCookies,
    ResponseCookies: cookies.ResponseCookies,
    ActionDidNotRevalidate: require("next/dist/shared/lib/action-revalidation-kind")
      .ActionDidNotRevalidate,
    synchronizeMutableCookies: require("next/dist/server/async-storage/request-store")
      .synchronizeMutableCookies,
    executeRevalidates: require("next/dist/server/revalidation-utils").executeRevalidates,
    isRedirectError: require("next/dist/client/components/redirect-error").isRedirectError,
    isHTTPAccessFallbackError:
      require("next/dist/client/components/http-access-fallback/http-access-fallback")
        .isHTTPAccessFallbackError,
    getDraftModeProviderForCacheScope:
      require("next/dist/server/app-render/work-unit-async-storage.external")
        .getDraftModeProviderForCacheScope,
  };
  for (const name of ["workAsyncStorage", "workUnitAsyncStorage", "actionAsyncStorage"] as const) {
    if (!(loaded[name] instanceof AsyncLocalStorage)) {
      throw new Error(
        `[${PACKAGE_NAME}] Next's ${name} is not an AsyncLocalStorage because a Next module was loaded before the ${PACKAGE_NAME} clientSetup. Pass nextAdapter() to the adapters of rscTestkit() and do not load Next modules before the test setup files.`,
      );
    }
  }
  return loaded;
}

export function getInternals() {
  return (internals ??= load());
}
