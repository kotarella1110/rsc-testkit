import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getNextNavigations, routeRequest } from "@rsc-testkit/next";
import HomePage from "../app/page.tsx" with { env: "react-server" };
import PostPage from "../app/posts/[slug]/page.tsx" with { env: "react-server" };
import PostsPage from "../app/posts/page.tsx" with { env: "react-server" };

describe("next/link, next/form and next/image", () => {
  it("renders next/link from a Server Component and reads env from next.config", async () => {
    await renderServer(<HomePage />);
    expect(screen.getByRole("heading", { name: "Example Blog" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All posts" })).toHaveAttribute("href", "/posts");
  });

  it("records the navigation of a next/form submit", async () => {
    const { request, pageProps } = routeRequest("/posts", { url: "/posts" });
    await renderServer(<PostsPage {...pageProps} />, { request });
    await userEvent.type(screen.getByRole("textbox", { name: "Search" }), "hello");
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(getNextNavigations()).toEqual([{ type: "push", url: "/posts?q=hello", scroll: true }]);
  });

  it("builds next/image URLs with the images option of next.config", async () => {
    const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });
    await renderServer(<PostPage {...pageProps} />, { request });
    expect(screen.getByRole("img", { name: "Ada" })).toHaveAttribute(
      "src",
      expect.stringContaining("/_next/image?url=https%3A%2F%2Fimages.example.com%2Fada.png"),
    );
  });
});
