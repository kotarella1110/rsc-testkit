import { fc } from "@fast-check/vitest";
import { describe, expect, test } from "vitest";
import { parseCookieHeader, parseSetCookies, serializeCookies } from "./cookies.ts";

// Fails when an upgrade of Next.js changes the internals the adapter relies on
describe("Next.js internals", () => {
  test("serializes and parses cookies with Next's encoding", () => {
    const header = serializeCookies(new Map([["a b", "c d;e"]]));
    expect(parseCookieHeader(header)).toEqual([["a b", "c d;e"]]);
    expect(parseSetCookies(["x=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT"])).toEqual([
      expect.objectContaining({ name: "x", value: "", expires: new Date(0) }),
    ]);
  });

  test("gives back every cookie of the jar after a round trip through the Cookie header", () => {
    // Next writes names as they are, so they stay within the token characters that RFC 6265 allows
    const cookieName = fc.stringMatching(/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/);
    // Whole graphemes, since encodeURIComponent throws on a lone surrogate
    const value = fc.string({ unit: "grapheme" });
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.tuple(cookieName, value), { selector: ([key]) => key }),
        (pairs) => {
          expect(parseCookieHeader(serializeCookies(new Map(pairs)))).toEqual(pairs);
        },
      ),
    );
  });
});
