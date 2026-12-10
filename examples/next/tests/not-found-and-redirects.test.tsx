import { describe, expect, it } from "vitest";
import { renderServer } from "@rsc-testkit/react";
import { routeRequest } from "@rsc-testkit/next";
import OldPostPage from "../app/old-posts/[slug]/page.tsx" with { env: "react-server" };
import PostPage from "../app/posts/[slug]/page.tsx" with { env: "react-server" };

describe("notFound(), redirect() and permanentRedirect()", () => {
  it("rejects renderServer with notFound(), checked with toBeNotFound", async () => {
    const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/missing" });
    await expect(renderServer(<PostPage {...pageProps} />, { request })).rejects.toBeNotFound();
  });

  it("rejects renderServer with permanentRedirect(), checked with toRedirectTo", async () => {
    const { request, pageProps } = routeRequest("/old-posts/[slug]", { url: "/old-posts/hello" });
    await expect(renderServer(<OldPostPage {...pageProps} />, { request })).rejects.toRedirectTo(
      "/posts/hello",
      { type: "replace", status: 308 },
    );
  });
});
