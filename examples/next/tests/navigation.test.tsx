import { waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getNextNavigations, getNextRequests, routeRequest } from "@rsc-testkit/next";
import PostsPage from "../app/posts/page.tsx" with { env: "react-server" };

const { request, pageProps } = routeRequest("/posts", { url: "/posts?q=hello" });

describe("navigations", () => {
  it("records router.push and router.replace", async () => {
    await renderServer(<PostsPage {...pageProps} />, { request });
    await userEvent.click(screen.getByRole("button", { name: "Posts about Next" }));
    await userEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(getNextNavigations()).toEqual([
      { type: "push", url: "/posts?q=next", scroll: true },
      { type: "replace", url: "/posts", scroll: true },
    ]);
  });

  it("records clicks on next/link", async () => {
    await renderServer(<PostsPage {...pageProps} />, { request });
    await userEvent.click(screen.getByRole("link", { name: "Hello Next.js" }));
    expect(getNextNavigations()).toEqual([{ type: "push", url: "/posts/hello", scroll: true }]);
  });

  it("renders the page again on the server with router.refresh()", async () => {
    await renderServer(<PostsPage {...pageProps} />, { request });
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
    // The page looks the same after the refresh, so wait for the second render rather than for the heading
    await waitFor(() =>
      expect(getNextRequests().map((record) => record.phase)).toEqual(["render", "render"]),
    );
  });
});
