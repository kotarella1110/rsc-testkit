import { AsyncLocalStorage } from "node:async_hooks";
import { globalKey } from "./constants.ts";
import type { ResponseCookie } from "./internals/server/cookies.ts";
import type { NextCacheLife } from "./internals/server/useCacheScope.ts";

export interface NextRequestRecord {
  phase: "render" | "action";
  // Set-Cookie headers of this response. cookies().delete results in an expired cookie with an empty value
  setCookies: ResponseCookie[];
  revalidatedPaths: { path: string; type?: "page" | "layout" }[];
  revalidatedTags: string[];
  // Whether refresh() from next/cache was called
  refreshed: boolean;
  // Whether Next.js re-renders the page in the response to this Action. Always false for renders that are not Actions
  rerendered: boolean;
  // Resolves when every after() callback has finished and rejects when one throws
  after: Promise<void>;
  // Each "use cache" call, in the order the calls finished
  cacheCalls: NextCacheCall[];
}

export type NextCacheCall = {
  // The name of the function as written, or undefined for an anonymous function
  name: string | undefined;
  // "<file relative to the Vite root>:<line>:<column>" of the function, which tells apart functions without a name
  location: string;
  // "default", or the word after "use cache:"
  kind: "default" | "private" | "remote" | (string & {});
  // The "use cache" call this one ran in
  parent: NextCacheCall | undefined;
  // cacheTag() of this call and the tags of the "use cache" calls nested in it
  tags: string[];
  cacheLife: NextCacheLife;
};

type Store = {
  requests: NextRequestRecord[];
  current: AsyncLocalStorage<NextRequestRecord>;
};

// Evaluated as separate modules on the server side (re-evaluated in the rsc environment) and on the test side, so one instance lives on globalThis
const g = globalThis as { [key: symbol]: Store | undefined };
const KEY = globalKey("requests");

function store() {
  return (g[KEY] ??= {
    requests: [],
    current: new AsyncLocalStorage(),
  });
}

export function runInRequest<T>(record: NextRequestRecord, callback: () => T) {
  return store().current.run(record, callback);
}

export function currentRequest() {
  return store().current.getStore();
}

export function addRequest(record: NextRequestRecord) {
  store().requests.push(record);
}

// Renders and Server Actions of the current test, in order
export function getNextRequests(): readonly NextRequestRecord[] {
  return [...store().requests];
}

// The last Server Action called in the current test, or undefined
export function getLastNextAction(): NextRequestRecord | undefined {
  return getNextRequests().findLast((request) => request.phase === "action");
}

export function clearNextRequests() {
  store().requests = [];
}
