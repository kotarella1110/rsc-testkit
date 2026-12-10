// "use cache" results are never stored, so a test cannot show that a second call is served from the cache without
// calling the API, or that revalidateTag / updateTag make the next call fetch again. Check those against the app
// started with next build and next start, in E2E tests.
import { describe, expect, it } from "vitest";
import { renderServer } from "@rsc-testkit/react";
import { LatestPostsPage } from "./__fixtures__/CachedPage.tsx" with { env: "react-server" };
import { server } from "./api.ts";

describe('"use cache"', () => {
  it("calls the API again on the second render, where Next.js would serve the stored result", async () => {
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => {
      requests.push(new URL(request.url).pathname);
    });
    await renderServer(<LatestPostsPage />);
    await renderServer(<LatestPostsPage />);
    expect(requests).toEqual(["/posts", "/posts"]);
  });
});
