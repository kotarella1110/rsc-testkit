import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";
import { getInternals } from "./serverModules.ts";

export type { ResponseCookie };

export function serializeCookies(cookies: Map<string, string>) {
  const { RequestCookies } = getInternals();
  const headers = new Headers();
  const requestCookies = new RequestCookies(headers);
  for (const [name, value] of cookies) requestCookies.set(name, value);
  return headers.get("cookie") ?? "";
}

export function parseCookieHeader(header: string) {
  const { RequestCookies } = getInternals();
  return new RequestCookies(new Headers({ cookie: header }))
    .getAll()
    .map(({ name, value }) => [name, value] as const);
}

export function parseSetCookies(setCookies: string[]): ResponseCookie[] {
  const { ResponseCookies } = getInternals();
  const headers = new Headers();
  for (const setCookie of setCookies) headers.append("set-cookie", setCookie);
  // Next's parser turns an empty Set-Cookie value (emitted by cookies().delete) into a cookie without a value
  return new ResponseCookies(headers)
    .getAll()
    .map((cookie) => ({ ...cookie, value: cookie.value ?? "" }));
}
