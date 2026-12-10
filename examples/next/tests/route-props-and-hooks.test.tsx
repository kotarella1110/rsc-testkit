import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { routeRequest } from "@rsc-testkit/next";
import PostsPage from "../app/posts/page.tsx" with { env: "react-server" };
import PostPage from "../app/posts/[slug]/page.tsx" with { env: "react-server" };

describe("url, params and searchParams", () => {
  it("builds the page props and the values of usePathname, useSearchParams and useParams from one request", async () => {
    const { request, pageProps } = routeRequest("/posts", { url: "/posts?q=testing" });
    await renderServer(<PostsPage {...pageProps} />, { request });
    expect(screen.getByText("Showing /posts?q=testing with params {}")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Testing Server Components" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Hello Next.js" })).not.toBeInTheDocument();
  });

  it("matches params from the route, and renders another url with with() and rerender()", async () => {
    const post = routeRequest("/posts/[slug]", { url: "/posts/hello" });
    const view = await renderServer(<PostPage {...post.pageProps} />, { request: post });
    expect(screen.getByRole("heading", { name: "Hello Next.js" })).toBeInTheDocument();

    const other = post.with({ url: "/posts/testing" });
    await view.rerender(<PostPage {...other.pageProps} />, { request: other });
    expect(screen.getByRole("heading", { name: "Testing Server Components" })).toBeInTheDocument();
  });

  it("rejects props made for another request than the one rendered", async () => {
    const post = routeRequest("/posts/[slug]", { url: "/posts/hello" });
    const other = post.with({ url: "/posts/testing" });
    await expect(
      renderServer(<PostPage {...other.pageProps} />, { request: post }),
    ).rejects.toThrow("made by routeRequest() for another request");
  });
});
