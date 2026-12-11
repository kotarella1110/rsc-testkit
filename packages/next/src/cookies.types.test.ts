import type { ResponseCookie as NextResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";
import { describe, expectTypeOf, test } from "vitest";
import type { ResponseCookie } from "./cookies.ts";

// cookies.ts takes the type from next/server so the published declarations do not import next/dist. Fails when Next.js changes it
describe("cookie types", () => {
  test("ResponseCookie matches the cookie type of Next.js", () => {
    expectTypeOf<ResponseCookie>().toEqualTypeOf<NextResponseCookie>();
  });
});
