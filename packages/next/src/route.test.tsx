import { expect, test } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { getNextNavigations, routeRequest } from "@rsc-testkit/next";
import { RoutePage } from "./__tests__/fixtures/RoutePage.tsx" with { env: "react-server" };
import { RouterPage } from "./__tests__/fixtures/RouterPage.tsx" with { env: "react-server" };
import { RequestUrl } from "./__tests__/fixtures/RequestUrl.tsx" with { env: "react-server" };
import { SectionLayout } from "./__tests__/fixtures/LayoutPage.tsx" with { env: "react-server" };

const initialHref = window.location.href;

const post = routeRequest("/(blog)/posts/[slug]", { url: "/posts/hello?page=2#top" });

test("usePathname, useSearchParams and useParams read the url, with params matched from the route", async () => {
  await renderServer(<RouterPage />, { request: post });
  expect(screen.getByText("pathname: /posts/hello")).toBeInTheDocument();
  expect(screen.getByText("search: page=2")).toBeInTheDocument();
  expect(screen.getByText('params: {"slug":"hello"}')).toBeInTheDocument();
  expect(window.location.pathname).toBe("/posts/hello");
  expect(window.location.search).toBe("?page=2");
  expect(window.location.hash).toBe("#top");
});

test("puts the url without the hash into Next's request store on the server", async () => {
  await renderServer(<RequestUrl />, { request: post });
  expect(screen.getByText("request url: /posts/hello?page=2")).toBeInTheDocument();
});

test("restores the jsdom URL after the test", () => {
  expect(window.location.href).toBe(initialHref);
});

test("pageProps match the hooks of child Client Components", async () => {
  const { request, pageProps } = post;
  await renderServer(<RoutePage {...pageProps} />, { request });
  expect(screen.getByText("prop slug: hello")).toBeInTheDocument();
  expect(screen.getByText('params: {"slug":"hello"}')).toBeInTheDocument();
});

test("decodes params and splits catch-all segments as Next.js does", async () => {
  const encoded = routeRequest("/posts/[slug]", { url: "/posts/h%C3%A9llo" });
  expect(await encoded.pageProps.params).toEqual({ slug: "héllo" });
  const docs = routeRequest("/docs/[...path]", { url: "/docs/a/b" });
  expect(await docs.pageProps.params).toEqual({ path: ["a", "b"] });
  const optional = routeRequest("/shop/[[...filters]]", { url: "/shop" });
  expect(await optional.pageProps.params).toEqual({});
});

test("repeated searchParams keys become arrays in props and hooks", async () => {
  const { request, pageProps } = post.with({ url: "/posts/hello?tag=a&tag=b" });
  await renderServer(<RoutePage {...pageProps} />, { request });
  expect(screen.getByText('prop tag: ["a","b"]')).toBeInTheDocument();
  expect(screen.getByText('tags: ["a","b"]')).toBeInTheDocument();
});

test("pageProps creates new Promises on every read", () => {
  expect(post.pageProps.params).not.toBe(post.pageProps.params);
  expect(post.pageProps.searchParams).not.toBe(post.pageProps.searchParams);
});

test("builds the url from searchParams and hash, and takes the path of a static route", () => {
  expect(
    routeRequest("/search", { searchParams: { q: "rsc", tag: ["a", "b"] }, hash: "top" }).url,
  ).toBe("/search?q=rsc&tag=a&tag=b#top");
  expect(routeRequest("/(shop)/cart").url).toBe("/cart");
});

test("takes headers as any HeadersInit", () => {
  const request = routeRequest("/", { headers: new Headers({ "X-Trace": "1" }) });
  expect(request.headers).toEqual({ "x-trace": "1" });
});

test("with() matches the params again from the new url", async () => {
  const other = post.with({ url: "/posts/other" });
  expect(other.url).toBe("/posts/other");
  expect(await other.pageProps.params).toEqual({ slug: "other" });
  expect(await post.pageProps.params).toEqual({ slug: "hello" });
});

test("a page without layout reads [] from useSelectedLayoutSegments", async () => {
  await renderServer(<RouterPage />, { request: post });
  expect(screen.getByText("segments: []")).toBeInTheDocument();
  expect(screen.getByText("segment: null")).toBeInTheDocument();
});

test("a layout reads the segments below it, route groups included, and the params up to it", async () => {
  const inRoot = routeRequest("/(blog)/posts/[slug]", { url: "/posts/hello", layout: "/" });
  await renderServer(<SectionLayout {...inRoot.layoutProps}>body</SectionLayout>, {
    request: inRoot,
  });
  expect(screen.getByText('segments: ["(blog)","posts","hello"]')).toBeInTheDocument();
  expect(screen.getByText("segment: (blog)")).toBeInTheDocument();
  expect(screen.getByText("layout params: {}")).toBeInTheDocument();
  expect(screen.getByText("body")).toBeInTheDocument();
});

test("a layout at a dynamic segment receives that param", async () => {
  const request = routeRequest("/[team]/posts/[slug]", {
    url: "/core/posts/hello",
    layout: "/[team]",
  });
  await renderServer(<SectionLayout {...request.layoutProps}>body</SectionLayout>, { request });
  expect(screen.getByText('layout params: {"team":"core"}')).toBeInTheDocument();
  expect(screen.getByText('segments: ["posts","hello"]')).toBeInTheDocument();
  expect(screen.getByText('params: {"team":"core","slug":"hello"}')).toBeInTheDocument();
});

test("rerender() with a request from with() moves the props and the hooks to the new url", async () => {
  const view = await renderServer(<RoutePage {...post.pageProps} />, { request: post });
  const next = post.with({ url: "/posts/other" });
  await view.rerender(<RoutePage {...next.pageProps} />, { request: next });
  expect(screen.getByText("prop slug: other")).toBeInTheDocument();
  expect(screen.getByText("pathname: /posts/other")).toBeInTheDocument();
  expect(screen.getByText('params: {"slug":"other"}')).toBeInTheDocument();
});

test("rejects props made for another request, before rendering", async () => {
  const other = post.with({ url: "/posts/other" });
  await expect(renderServer(<RoutePage {...other.pageProps} />, { request: post })).rejects.toThrow(
    "The params prop was made by routeRequest() for another request than the request option",
  );
  await expect(renderServer(<RoutePage {...post.pageProps} />)).rejects.toThrow(
    "for another request than the request option, which is missing",
  );
  const view = await renderServer(<RoutePage {...post.pageProps} />, { request: post });
  await expect(view.rerender(<RoutePage {...other.pageProps} />)).rejects.toThrow(
    "for another request than the request option",
  );
});

test("records relative router.push URLs against the url", async () => {
  await renderServer(<RouterPage />, { request: post });
  await userEvent.click(screen.getByRole("button", { name: "push relative" }));
  expect(getNextNavigations()).toEqual([
    { type: "push", url: "/posts/hello?page=3", scroll: true },
  ]);
});

test("records a relative redirect() in an Action against the pathname of the url", async () => {
  const { request, pageProps } = post;
  await renderServer(<RoutePage {...pageProps} />, { request });
  await userEvent.click(screen.getByRole("button", { name: "redirect relative" }));
  await waitFor(() =>
    expect(getNextNavigations()).toEqual([{ type: "push", url: "/posts/edit", scroll: true }]),
  );
});

test("router.refresh() keeps the url", async () => {
  await renderServer(<RouterPage />, { request: post });
  const before = Number(/\d+/.exec(screen.getByText(/^renders:/).textContent)![0]);
  await userEvent.click(screen.getByRole("button", { name: "refresh" }));
  await waitFor(() => expect(screen.getByText(`renders: ${before + 1}`)).toBeInTheDocument());
  expect(screen.getByText("pathname: /posts/hello")).toBeInTheDocument();
  expect(screen.getByText("search: page=2")).toBeInTheDocument();
});

test.each(["https://example.com/posts", "posts/hello", "//example.com/x"])(
  "throws for url %s that is not a path starting with /",
  async (url) => {
    await expect(renderServer(<RouterPage />, { request: { url } })).rejects.toThrow(
      'The url must be a path that starts with a single "/"',
    );
    expect(() => routeRequest("/posts/[slug]", { url: url as "/posts/x" })).toThrow(
      'The url must be a path that starts with a single "/"',
    );
  },
);

test("throws when the url does not match the route", () => {
  expect(() => routeRequest("/posts/[slug]", { url: "/users/1" as "/posts/1" })).toThrow(
    'The url "/users/1" does not match the route "/posts/[slug]"',
  );
});

test("throws when a dynamic route has no url", () => {
  // @ts-expect-error -- A dynamic route needs a url
  expect(() => routeRequest("/posts/[slug]")).toThrow("has dynamic segments, so a url is needed");
});

test("throws when the layout is not a leading part of the route", () => {
  expect(() =>
    // @ts-expect-error -- The layout must be a leading part of the route
    routeRequest("/(blog)/posts/[slug]", { url: "/posts/a", layout: "/posts" }),
  ).toThrow('The layout "/posts" is not a part of the route "/(blog)/posts/[slug]"');
});

test("throws when both the url and searchParams carry a search", () => {
  expect(() =>
    // @ts-expect-error -- The search goes in one of them
    routeRequest("/search", { url: "/search?q=a", searchParams: { q: "b" } }),
  ).toThrow("Both a search in the url");
});
