import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { routeRequest } from "@rsc-testkit/next";
import PostsPage from "../app/posts/page.tsx" with { env: "react-server" };
import { server } from "./api.ts";

describe("unstable_cache", () => {
  it("reuses the cached result across renders in the same test file", async () => {
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => {
      requests.push(new URL(request.url).pathname);
    });
    const { request, pageProps } = routeRequest("/posts", { url: "/posts" });
    await renderServer(<PostsPage {...pageProps} />, { request });
    await renderServer(<PostsPage {...pageProps} />, { request });
    expect(screen.getAllByRole("link", { name: "Hello Next.js" })).toHaveLength(2);
    expect(requests).toEqual(["/posts"]);
  });
});
