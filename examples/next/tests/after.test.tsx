import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getLastNextAction, routeRequest } from "@rsc-testkit/next";
import PostPage from "../app/posts/[slug]/page.tsx" with { env: "react-server" };
import { server } from "./api.ts";

describe("after()", () => {
  it("runs after the response, and the test can wait for it", async () => {
    const events: unknown[] = [];
    server.events.on("request:start", async ({ request }) => {
      if (request.method === "POST") events.push(await request.clone().json());
    });
    const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });
    await renderServer(<PostPage {...pageProps} />, { request });
    await userEvent.click(screen.getByRole("button", { name: "Like" }));
    await screen.findByRole("button", { name: "Unlike" });
    await getLastNextAction()?.after;
    expect(events).toEqual([{ event: "liked hello" }]);
  });
});
