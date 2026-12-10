import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getLastNextAction, routeRequest } from "@rsc-testkit/next";
import PostPage from "../app/posts/[slug]/page.tsx" with { env: "react-server" };

const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });

describe("cookies().set and cookies().delete in Server Actions", () => {
  it("records the Set-Cookie of the response and the page rendered after the action reads it", async () => {
    await renderServer(<PostPage {...pageProps} />, { request });
    await userEvent.click(screen.getByRole("button", { name: "Like" }));
    expect(await screen.findByRole("button", { name: "Unlike" })).toBeInTheDocument();
    expect(getLastNextAction()?.setCookies).toContainEqual(
      expect.objectContaining({ name: "liked-hello", value: "1" }),
    );
  });

  it("deletes a cookie with an expired Set-Cookie", async () => {
    const liked = request.with({ cookies: { "liked-hello": "1" } });
    await renderServer(<PostPage {...liked.pageProps} />, { request: liked });
    await userEvent.click(screen.getByRole("button", { name: "Unlike" }));
    expect(await screen.findByRole("button", { name: "Like" })).toBeInTheDocument();
    expect(getLastNextAction()?.setCookies).toContainEqual(
      expect.objectContaining({ name: "liked-hello", value: "" }),
    );
  });
});
