import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getLastNextAction, routeRequest } from "@rsc-testkit/next";
import PostPage from "../app/posts/[slug]/page.tsx" with { env: "react-server" };
import PostsPage from "../app/posts/page.tsx" with { env: "react-server" };
import { posts, server } from "./api.ts";

describe("revalidation in Server Actions", () => {
  it("records revalidatePath and renders the page again in the same response", async () => {
    const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });
    await renderServer(<PostPage {...pageProps} />, { request });
    await userEvent.click(screen.getByRole("button", { name: "Like" }));
    expect(await screen.findByRole("button", { name: "Unlike" })).toBeInTheDocument();
    expect(getLastNextAction()).toMatchObject({
      revalidatedPaths: [{ path: "/posts/hello" }],
      rerendered: true,
    });
  });

  it("drops unstable_cache entries with updateTag and fetches again", async () => {
    const { request, pageProps } = routeRequest("/posts", { url: "/posts" });
    await renderServer(<PostsPage {...pageProps} />, { request });
    server.use(
      http.get("https://api.example.com/posts", () =>
        HttpResponse.json([...posts, { ...posts[0], slug: "new", title: "A new post" }]),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Reload posts" }));
    expect(await screen.findByRole("link", { name: "A new post" })).toBeInTheDocument();
    expect(getLastNextAction()?.revalidatedTags).toEqual(["posts"]);
  });
});
