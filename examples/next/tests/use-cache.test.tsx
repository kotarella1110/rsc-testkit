// "use cache" runs as Next.js runs it in Draft Mode: every call executes and nothing is stored. Passing these tests
// does not show that results are cached or that revalidateTag / updateTag refresh them; see
// use-cache-is-not-stored.test.tsx and the "use cache" section of the @rsc-testkit/next README.
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getLastNextAction, getNextRequests } from "@rsc-testkit/next";
import {
  CookieInCachePage,
  LatestPostsPage,
  PostCountPage,
} from "./__fixtures__/CachedPage.tsx" with { env: "react-server" };
import { server } from "./api.ts";

describe('"use cache"', () => {
  it("runs the function on every call", async () => {
    const requests: string[] = [];
    server.events.on("request:start", ({ request }) => {
      requests.push(new URL(request.url).pathname);
    });
    const view = await renderServer(<LatestPostsPage />);
    await view.refresh();
    expect(screen.getByText("Hello Next.js")).toBeInTheDocument();
    expect(requests).toEqual(["/posts", "/posts"]);
  });

  it("throws Next's error when cookies() is read inside it", async () => {
    await expect(
      renderServer(<CookieInCachePage />, { request: { cookies: { name: "Ada" } } }),
    ).rejects.toThrow(/cookies\(\)/);
  });

  it("records the tags of each function, which the tags an action revalidates can be compared with", async () => {
    await renderServer(<LatestPostsPage />);
    const latestPosts = getNextRequests()[0].cacheCalls.find((call) => call.name === "latestPosts");
    expect(latestPosts).toMatchObject({
      tags: ["posts"],
      cacheLife: { revalidate: 3600, explicit: true },
    });

    await userEvent.click(screen.getByRole("button", { name: "Reload posts" }));
    await expect.poll(() => getLastNextAction()?.revalidatedTags).toEqual(["posts"]);
    expect(latestPosts?.tags).toEqual(expect.arrayContaining(getLastNextAction()!.revalidatedTags));
  });

  it("throws when the function reads an argument React Flight cannot serialize", async () => {
    // Pass the locale string instead, and create the Intl.NumberFormat inside the function
    await expect(renderServer(<PostCountPage />)).rejects.toThrow(/temporary client reference/);
  });
});
