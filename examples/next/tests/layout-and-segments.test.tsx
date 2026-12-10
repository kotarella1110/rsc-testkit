import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { routeRequest } from "@rsc-testkit/next";
import PostsLayout from "../app/posts/layout.tsx" with { env: "react-server" };

describe("a layout on its own", () => {
  it("renders with layoutProps and children, and useSelectedLayoutSegment reads the segment below it", async () => {
    const post = routeRequest("/posts/[slug]", { url: "/posts/hello", layout: "/posts" });
    await renderServer(<PostsLayout {...post.layoutProps}>The page</PostsLayout>, {
      request: post,
    });
    expect(screen.getByText("Section: hello")).toBeInTheDocument();
    expect(screen.getByText("The page")).toBeInTheDocument();
  });

  it("reads no segment for the page at the layout itself", async () => {
    const posts = routeRequest("/posts", { layout: "/posts" });
    await renderServer(<PostsLayout {...posts.layoutProps}>The list</PostsLayout>, {
      request: posts,
    });
    expect(screen.getByText("Section: index")).toBeInTheDocument();
  });
});
