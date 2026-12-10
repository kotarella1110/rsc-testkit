import { describe, expect, expectTypeOf, test } from "vitest";
import { routeRequest, type RouteParamsOf } from "@rsc-testkit/next";

describe("types of routeRequest", () => {
  test("derives params from the route, in the shape of Next's ParamMap", () => {
    expectTypeOf<RouteParamsOf<"/(blog)/posts/[slug]">>().toEqualTypeOf<{ slug: string }>();
    expectTypeOf<RouteParamsOf<"/docs/[...path]">>().toEqualTypeOf<{ path: string[] }>();
    expectTypeOf<RouteParamsOf<"/shop/[[...filters]]">>().toEqualTypeOf<{
      filters?: string[];
    }>();
    const post = routeRequest("/(blog)/posts/[slug]", { url: "/posts/hello" });
    expectTypeOf(post.pageProps.params).toEqualTypeOf<Promise<{ slug: string }>>();
  });

  test("checks the url against the route", () => {
    routeRequest("/(blog)/posts/[slug]", { url: "/posts/hello?page=2" });
    // @ts-expect-error -- The url belongs to another route
    expect(() => routeRequest("/(blog)/posts/[slug]", { url: "/users/1" })).toThrow(
      "does not match the route",
    );
    routeRequest("/shop/[[...filters]]", { url: "/shop" });
  });

  test("has layoutProps only with a layout, typed with the params up to it", () => {
    const post = routeRequest("/[team]/posts/[slug]", { url: "/core/posts/hello" });
    // @ts-expect-error -- No layout was given
    expect(() => post.layoutProps).toThrow("layoutProps needs the layout");
    const inLayout = routeRequest("/[team]/posts/[slug]", {
      url: "/core/posts/hello",
      layout: "/[team]",
    });
    expectTypeOf(inLayout.layoutProps.params).toEqualTypeOf<Promise<{ team: string }>>();
    expectTypeOf(inLayout.with({ url: "/other/posts/a" }).layoutProps.params).toEqualTypeOf<
      Promise<{ team: string }>
    >();
  });

  test("takes the toRedirectTo options", async () => {
    const rejected = Promise.reject(new Error("not a redirect"));
    await expect(rejected).rejects.not.toRedirectTo("/a", { type: "push", status: 307 });
    // @ts-expect-error -- Next.js redirects with 307 or 308
    await expect(rejected).rejects.not.toRedirectTo("/a", { status: 301 });
  });
});
