import type { ActionResult, RscCall } from "@rsc-testkit/react/adapter";
import { PACKAGE_NAME } from "./constants.ts";
import {
  parseCookieHeader,
  parseSetCookies,
  serializeCookies,
  type ResponseCookie,
} from "./internals/server/cookies.ts";
import { clearIncrementalCache } from "./internals/server/incrementalCache.ts";
import { createRequestScope, type NextRequestScope } from "./internals/server/requestScope.ts";
import { installAsyncLocalStorage } from "./internals/shared/asyncLocalStorage.ts";
import { addRequest, currentRequest, runInRequest, type NextRequestRecord } from "./requests.ts";
import { getNextConfig } from "./runtimeConfig.ts";
import { parseRoute } from "./route.ts";

installAsyncLocalStorage();
// Evaluated once per unit of server module evaluation
clearIncrementalCache();

type NextRequestContext = {
  cookies?: Record<string, string>;
  headers?: Record<string, string>;
  url?: string;
  route?: string;
  layout?: string;
};

const scopes = new WeakMap<NextRequestRecord, NextRequestScope>();

// Plays the browser's cookie jar: Set-Cookie from an Action reaches the following renders and Actions of one renderServer().
// rerender() with another request starts again from the cookies of that request, which the test gave on purpose
const jars = new WeakMap<object, { request: unknown; jar: Map<string, string> }>();

function jarOf(renderKey: object, request: NextRequestContext | undefined) {
  const current = jars.get(renderKey);
  if (current && current.request === request) return current.jar;
  const header = new Headers(request?.headers).get("cookie");
  const jar = new Map([
    ...(header ? parseCookieHeader(header) : []),
    ...Object.entries(request?.cookies ?? {}),
  ]);
  jars.set(renderKey, { request, jar });
  return jar;
}

function isExpired(cookie: ResponseCookie) {
  if (cookie.maxAge !== undefined) return cookie.maxAge <= 0;
  if (cookie.expires === undefined) return false;
  return new Date(cookie.expires).getTime() <= Date.now();
}

function applySetCookies(jar: Map<string, string>, cookies: ResponseCookie[]) {
  for (const cookie of cookies) {
    if (isExpired(cookie)) jar.delete(cookie.name);
    else jar.set(cookie.name, cookie.value);
  }
}

function requestHeaders(request: NextRequestContext | undefined, jar: Map<string, string>) {
  const headers = new Headers(request?.headers);
  headers.delete("cookie");
  if (jar.size > 0) headers.set("cookie", serializeCookies(jar));
  return headers;
}

// Next's AfterContext runs after() callbacks once the response (Flight) has been sent
function createLifecycle() {
  const pending: Promise<unknown>[] = [];
  const errors: unknown[] = [];
  const listeners: (() => void)[] = [];
  let closed = false;
  let markClosed!: () => void;
  const whenClosed = new Promise<void>((resolve) => (markClosed = resolve));
  async function settle() {
    await whenClosed;
    // after() calls made inside callbacks add to the list while waiting
    for (let count = -1; count !== pending.length;) {
      count = pending.length;
      await Promise.all(pending);
    }
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "Tasks passed to after() threw");
  }
  return {
    lifecycle: {
      waitUntil: (promise: Promise<unknown>) => void pending.push(promise),
      onClose: (callback: () => void) => {
        if (closed) callback();
        else listeners.push(callback);
      },
      onAfterTaskError: (error: unknown) => void errors.push(error),
    },
    close: () => {
      if (closed) return;
      closed = true;
      for (const listener of listeners.splice(0)) listener();
      markClosed();
    },
    settle,
  };
}

function closeWhenSent<T>(result: T, close: () => void): T {
  if (!(result instanceof ReadableStream)) {
    close();
    return result;
  }
  const reader = (result as ReadableStream<Uint8Array>).getReader();
  return new ReadableStream<Uint8Array>({
    // oxlint-disable-next-line typescript/consistent-return -- A ReadableStream pull() returns nothing; the stream is fed through the controller
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (!done) return controller.enqueue(value);
        close();
        controller.close();
      } catch (error) {
        close();
        controller.error(error);
      }
    },
    cancel(reason) {
      close();
      return reader.cancel(reason);
    },
  }) as T;
}

export async function wrapRequest<T>(
  requestContext: unknown,
  next: () => Promise<T>,
  call: RscCall,
): Promise<T> {
  const request = requestContext as NextRequestContext | undefined;
  const jar = jarOf(call.renderKey, request);
  let setCookies: string[] = [];
  const { lifecycle, close, settle } = createLifecycle();
  const route = parseRoute(request ?? {});
  const scope = createRequestScope({
    phase: call.phase,
    url: { pathname: route.pathname, search: route.search },
    headers: requestHeaders(request, jar),
    onUpdateCookies: (cookies) => (setCookies = cookies),
    lifecycle,
    config: getNextConfig(),
  });
  const after = settle();
  // Keep it from becoming an unhandled rejection when the test does not look at after(). Next.js logs it with console.error too
  after.catch(() => {});
  const record: NextRequestRecord = {
    phase: call.phase,
    setCookies: [],
    revalidatedPaths: [],
    revalidatedTags: [],
    cacheCalls: [],
    refreshed: false,
    rerendered: false,
    after,
  };
  addRequest(record);
  scopes.set(record, scope);

  let result: T;
  try {
    result = await runInRequest(record, () => scope.run(next));
  } catch (error) {
    close();
    throw error;
  } finally {
    // The Action is done once next() resolves. Rendering is not, but cookies can no longer change
    record.setCookies = parseSetCookies(setCookies);
    applySetCookies(jar, record.setCookies);
    record.rerendered = call.phase === "action" && scope.revalidated();
  }
  return closeWhenSent(result, close);
}

export function prepareRenderAfterAction(result: ActionResult) {
  const record = currentRequest();
  const scope = record && scopes.get(record);
  if (!scope)
    throw new Error(
      `[${PACKAGE_NAME}] prepareRenderAfterAction() was called outside of wrapRequest(). Call it inside the request that ran the Server Action.`,
    );
  return scope.prepareRenderAfterAction(result);
}
