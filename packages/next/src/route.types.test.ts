import type { ParamValue as NextParamValue } from "next/dist/server/request/params";
import type { SearchParams as NextSearchParams } from "next/dist/server/request/search-params";
import { describe, expectTypeOf, test } from "vitest";
import type { ParamValue, SearchParams } from "./route.ts";

// route.ts writes these types out so the published declarations do not import next/dist. Fails when Next.js changes them
describe("route types", () => {
  test("the params and searchParams types match the ones Next.js passes to pages", () => {
    expectTypeOf<ParamValue>().toEqualTypeOf<NextParamValue>();
    expectTypeOf<SearchParams>().toEqualTypeOf<NextSearchParams>();
  });
});
