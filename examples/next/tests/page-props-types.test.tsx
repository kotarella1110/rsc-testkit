// PageProps<"/route"> and LayoutProps<"/route"> are the global types Next.js generates with next dev, next build or
// next typegen (`pnpm typegen` here, run by `pnpm install` at the repository root). rsc-testkit.d.ts registers the
// generated AppRoutes, so routes are completed and checked.
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { routeRequest } from "@rsc-testkit/next";
import PostPage from "../app/posts/[slug]/page.tsx" with { env: "react-server" };

describe("routeRequest and the types Next.js generates", () => {
  it("gives pageProps assignable to PageProps of the route", async () => {
    const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });
    const props: PageProps<"/posts/[slug]"> = pageProps;
    await renderServer(<PostPage {...props} />, { request });
    expect(screen.getByRole("heading", { name: "Hello Next.js" })).toBeInTheDocument();
  });

  it("gives layoutProps that fit LayoutProps of the layout, with the children from the test", () => {
    const { layoutProps } = routeRequest("/posts/[slug]", {
      url: "/posts/hello",
      layout: "/posts",
    });
    const props: LayoutProps<"/posts"> = { ...layoutProps, children: null };
    expect(props.params).toBeInstanceOf(Promise);
  });

  it("fails the type check for props of another route", () => {
    const { pageProps } = routeRequest("/old-posts/[slug]", { url: "/old-posts/hello" });
    const props: PageProps<"/posts/[slug]"> = pageProps;
    expect(props.params).toBeInstanceOf(Promise);
    // @ts-expect-error -- /posts/[id] is not a route of the app
    expect(() => routeRequest("/posts/[id]", { url: "/posts/1" })).not.toThrow();
  });

  it("fails the type check for a url of another route", () => {
    // @ts-expect-error -- The url belongs to /old-posts/[slug]
    expect(() => routeRequest("/posts/[slug]", { url: "/old-posts/hello" })).toThrow(
      "does not match the route",
    );
  });
});
