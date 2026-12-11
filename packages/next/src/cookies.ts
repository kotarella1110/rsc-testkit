import { createRequire } from "node:module";
import type { NextRequest, NextResponse } from "next/server";
import { installAsyncLocalStorage } from "./internals/shared/asyncLocalStorage.ts";

export type ResponseCookie = ReturnType<NextResponse["cookies"]["getAll"]>[number];

const require = createRequire(import.meta.url);

let nextServer: typeof import("next/server") | undefined;

// Loaded on first use through Node's require, like the other Next.js server modules: next/server also evaluates after()
// and connection(), which create Next's AsyncLocalStorage, so it must not load before AsyncLocalStorage is installed
function loadNextServer() {
  if (nextServer) return nextServer;
  installAsyncLocalStorage();
  return (nextServer = require("next/server") as typeof import("next/server"));
}

function createRequest(headers?: HeadersInit): NextRequest {
  const { NextRequest } = loadNextServer();
  return new NextRequest("http://localhost/", { headers });
}

export function serializeCookies(cookies: Map<string, string>) {
  const request = createRequest();
  for (const [name, value] of cookies) request.cookies.set(name, value);
  return request.headers.get("cookie") ?? "";
}

export function parseCookieHeader(header: string) {
  return createRequest({ cookie: header })
    .cookies.getAll()
    .map(({ name, value }) => [name, value] as const);
}

export function parseSetCookies(setCookies: string[]): ResponseCookie[] {
  const { NextResponse } = loadNextServer();
  const headers = new Headers();
  for (const setCookie of setCookies) headers.append("set-cookie", setCookie);
  // Next's parser turns an empty Set-Cookie value (emitted by cookies().delete) into a cookie without a value
  return new NextResponse(null, { headers }).cookies
    .getAll()
    .map((cookie) => ({ ...cookie, value: cookie.value ?? "" }));
}
