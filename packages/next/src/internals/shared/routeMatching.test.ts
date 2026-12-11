import { fc } from "@fast-check/vitest";
import { describe, expect, test } from "vitest";
import { matchRoute, parseRoute, staticPathname, type RouteParams } from "../../route.ts";

type Part = { route: string; path: string[]; params: RouteParams };

// A last segment named page or route is the file of the route itself, which Next drops from the pathname
const staticName = fc
  .stringMatching(/^[a-z]{1,6}$/)
  .filter((name) => name !== "page" && name !== "route");
const segmentName = fc.stringMatching(/^[a-z][a-zA-Z0-9]{0,7}$/);
// "." and ".." are dot segments that URL parsing removes, so no request can carry them as a param
const paramValue = fc
  .string({ minLength: 1, unit: "grapheme" })
  .filter((value) => value !== "." && value !== "..");

const staticPart: fc.Arbitrary<Part> = fc.oneof(
  staticName.map((segment) => ({ route: segment, path: [segment], params: {} })),
  segmentName.map((group) => ({ route: `(${group})`, path: [], params: {} })),
  segmentName.map((slot) => ({ route: `@${slot}`, path: [], params: {} })),
);

// The index keeps the param names of one route unique
function middlePart(index: number): fc.Arbitrary<Part> {
  return fc.oneof(
    staticPart,
    fc.tuple(segmentName, paramValue).map(([param, value]) => ({
      route: `[${param}${index}]`,
      path: [value],
      params: { [`${param}${index}`]: value },
    })),
  );
}

const lastPart: fc.Arbitrary<Part> = fc.oneof(
  fc.constant<Part>({ route: "", path: [], params: {} }),
  fc
    .tuple(segmentName, fc.array(paramValue, { minLength: 1, maxLength: 3 }))
    .map(([param, values]) => ({
      route: `[...${param}]`,
      path: values,
      params: { [param]: values },
    })),
  fc.tuple(segmentName, fc.array(paramValue, { maxLength: 3 })).map(([param, values]) => ({
    route: `[[...${param}]]`,
    path: values,
    params: values.length > 0 ? { [param]: values } : {},
  })),
);

const routes = fc
  .integer({ min: 0, max: 5 })
  .chain((length) => fc.tuple(...Array.from({ length }, (_, index) => middlePart(index)), lastPart))
  .map(joinParts);

function joinParts(parts: Part[]) {
  return {
    route: `/${parts.map((part) => part.route).join("/")}`,
    path: parts.flatMap((part) => part.path),
    params: Object.assign({}, ...parts.map((part) => part.params)) as RouteParams,
  };
}

// Fails when an upgrade of Next.js changes the internals the adapter relies on
describe("Next.js internals", () => {
  test("Next's route matching drops route groups and slots, decodes params and splits catch-alls", () => {
    expect(matchRoute("/(blog)/@modal/posts/[slug]", "/posts/a%20b")).toEqual({ slug: "a b" });
    expect(matchRoute("/docs/[...path]", "/docs/a/b")).toEqual({ path: ["a", "b"] });
    expect(matchRoute("/shop/[[...filters]]", "/shop")).toEqual({});
    expect(staticPathname("/(shop)/cart")).toBe("/cart");
  });

  test("matching gives back the params encoded in a url of the route", () => {
    fc.assert(
      fc.property(routes, (generated) => {
        const url = `/${generated.path.map(encodeURIComponent).join("/")}`;
        const route = parseRoute({ route: generated.route, url });
        expect(route.params).toEqual(generated.params);
        expect(route.pathname).toBe(url);
      }),
    );
  });

  test("a route without params gives its url without the groups and slots", () => {
    fc.assert(
      fc.property(fc.array(staticPart, { maxLength: 6 }).map(joinParts), (generated) => {
        expect(parseRoute({ route: generated.route }).pathname).toBe(
          `/${generated.path.join("/")}`,
        );
      }),
    );
  });
});
