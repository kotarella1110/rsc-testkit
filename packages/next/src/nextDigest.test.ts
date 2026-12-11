import { fc } from "@fast-check/vitest";
import {
  getAccessFallbackHTTPStatus,
  isHTTPAccessFallbackError,
} from "next/dist/client/components/http-access-fallback/http-access-fallback";
import {
  getRedirectStatusCodeFromError,
  getRedirectTypeFromError,
  getURLFromRedirectError,
} from "next/dist/client/components/redirect";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import {
  forbidden,
  notFound,
  permanentRedirect,
  redirect,
  RedirectType,
  unauthorized,
} from "next/navigation";
import { afterEach, describe, expect, test, vi } from "vitest";
import { parseNextDigest, type NextDigest } from "./nextDigest.ts";

function parseWithNext(error: unknown): NextDigest | undefined {
  if (isRedirectError(error)) {
    return {
      kind: "redirect",
      type: getRedirectTypeFromError(error),
      url: getURLFromRedirectError(error),
      status: getRedirectStatusCodeFromError(error) as 303 | 307 | 308,
      digest: error.digest,
    };
  }
  if (isHTTPAccessFallbackError(error)) {
    return {
      kind: "http",
      status: getAccessFallbackHTTPStatus(error) as 401 | 403 | 404,
      digest: error.digest,
    };
  }
  return undefined;
}

// Strings that Number() reads as an allowed status without being written as one, strings that only parseInt() reads as one,
// and statuses Next does not allow
const statusLike = fc.constantFrom(
  "303",
  "307",
  "308",
  "401",
  "403",
  "404",
  "200",
  "302",
  "500",
  "",
  " 307",
  "404.0",
  "0x133",
  "3.07e2",
  "-0",
  "NaN",
  "0x194",
  "4.04e2",
  "404abc",
  "307abc",
);
const segment = fc.oneof(
  fc.constantFrom("push", "replace", "PUSH", "NEXT_REDIRECT", "NEXT_HTTP_ERROR_FALLBACK"),
  statusLike,
  fc.string(),
);
const prefix = fc.oneof(
  fc.constantFrom("NEXT_REDIRECT", "NEXT_HTTP_ERROR_FALLBACK"),
  fc.constantFrom("NEXT_NOT_FOUND", "next_redirect", " NEXT_REDIRECT", ""),
  fc.string(),
);
const anyDigest = fc
  .tuple(prefix, fc.array(segment, { maxLength: 6 }))
  .map(([head, rest]) => [head, ...rest].join(";"));
const url = fc.oneof(fc.webUrl({ withQueryParameters: true, withFragments: true }), fc.string());
const redirectDigest = fc
  .tuple(
    fc.oneof(fc.constantFrom("push", "replace"), segment),
    url,
    statusLike,
    fc.oneof(fc.constant(""), fc.string()),
  )
  .map(([type, to, status, tail]) => `NEXT_REDIRECT;${type};${to};${status};${tail}`);
const httpDigest = fc
  .tuple(statusLike, fc.array(fc.string(), { maxLength: 2 }))
  .map(([status, rest]) => ["NEXT_HTTP_ERROR_FALLBACK", status, ...rest].join(";"));

function errorWith(digest: unknown) {
  return Object.assign(new Error("digest"), { digest });
}

function thrownBy(callback: () => unknown) {
  try {
    callback();
  } catch (error) {
    return error;
  }
  throw new Error("Expected the callback to throw");
}

describe("parseNextDigest", () => {
  test("agrees with the digest checks of Next.js", () => {
    fc.assert(
      fc.property(fc.oneof(anyDigest, redirectDigest, httpDigest), (digest) => {
        const error = errorWith(digest);
        expect(parseNextDigest(error)).toEqual(parseWithNext(error));
      }),
    );
  });

  test("agrees with Next.js on values without a string digest", () => {
    const value = fc.oneof(
      fc.constantFrom(null, undefined, 0, false, "NEXT_HTTP_ERROR_FALLBACK;404"),
      fc.anything(),
      fc.anything().map(errorWith),
      fc.anything().map((digest) => ({ digest })),
      redirectDigest.map((digest) => Object.assign(() => {}, { digest })),
    );
    fc.assert(
      fc.property(value, (generated) => {
        expect(parseNextDigest(generated)).toEqual(parseWithNext(generated));
      }),
    );
  });

  test.each([
    {
      digest: "NEXT_REDIRECT;push;/a;b?c=;d;303;",
      expected: { kind: "redirect", type: "push", url: "/a;b?c=;d", status: 303 },
    },
    {
      digest: "NEXT_REDIRECT;replace;307;",
      expected: { kind: "redirect", type: "replace", url: "", status: 307 },
    },
    { digest: "NEXT_REDIRECT;replace;/a;302;", expected: undefined },
    { digest: "NEXT_REDIRECT;navigate;/a;307;", expected: undefined },
    { digest: "NEXT_REDIRECT;push;/a;307", expected: undefined },
    { digest: "NEXT_HTTP_ERROR_FALLBACK;404;extra", expected: { kind: "http", status: 404 } },
    { digest: "NEXT_HTTP_ERROR_FALLBACK;500", expected: undefined },
    { digest: "NEXT_HTTP_ERROR_FALLBACK", expected: undefined },
  ])("reads $digest", ({ digest, expected }) => {
    expect(parseNextDigest(errorWith(digest))).toEqual(expected && { ...expected, digest });
  });
});

describe("parseNextDigest on the errors thrown by next/navigation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test.each([
    {
      call: "redirect()",
      throws: () => redirect("/a;b?c=d#e"),
      expected: { kind: "redirect", type: "replace", url: "/a;b?c=d#e", status: 307 },
    },
    {
      call: "redirect() with push",
      throws: () => redirect("https://example.com/x", RedirectType.push),
      expected: { kind: "redirect", type: "push", url: "https://example.com/x", status: 307 },
    },
    {
      call: "permanentRedirect()",
      throws: () => permanentRedirect("/moved"),
      expected: { kind: "redirect", type: "replace", url: "/moved", status: 308 },
    },
    { call: "notFound()", throws: () => notFound(), expected: { kind: "http", status: 404 } },
    { call: "forbidden()", throws: () => forbidden(), expected: { kind: "http", status: 403 } },
    {
      call: "unauthorized()",
      throws: () => unauthorized(),
      expected: { kind: "http", status: 401 },
    },
  ])("reads the error of $call as Next.js does", ({ throws, expected }) => {
    vi.stubEnv("__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS", "true");
    const error = thrownBy(throws);
    expect(parseNextDigest(error)).toMatchObject(expected);
    expect(parseNextDigest(error)).toEqual(parseWithNext(error));
  });
});
