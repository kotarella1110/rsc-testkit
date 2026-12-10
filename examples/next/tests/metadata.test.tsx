import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { routeRequest } from "@rsc-testkit/next";
import { generateMetadata as postMetadata } from "../app/posts/[slug]/page.tsx" with {
  env: "react-server",
};
import { generateMetadata as postsMetadata } from "../app/posts/page.tsx" with {
  env: "react-server",
};
import { MetadataOf } from "@rsc-testkit/next/metadata" with { env: "react-server" };

// MetadataOf prints what generateMetadata returns as JSON
function metadata() {
  return JSON.parse(screen.getByTestId("metadata").textContent) as unknown;
}

describe("generateMetadata", () => {
  it("returns the metadata for the searchParams", async () => {
    const { request, pageProps } = routeRequest("/posts", { url: "/posts?q=next" });
    await renderServer(<MetadataOf generate={postsMetadata} {...pageProps} />, {
      request,
    });
    expect(metadata()).toEqual({ title: "Posts about next" });
  });

  it("returns the metadata for the params, including data fetched on the server", async () => {
    const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });
    await renderServer(<MetadataOf generate={postMetadata} {...pageProps} />, {
      request,
    });
    expect(metadata()).toEqual({ title: "Hello Next.js", authors: [{ name: "Ada" }] });
  });
});
