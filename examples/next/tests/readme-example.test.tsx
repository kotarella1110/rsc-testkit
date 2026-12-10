import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getLastNextAction, routeRequest } from "@rsc-testkit/next";
import PostPage from "../app/posts/[slug]/page.tsx" with { env: "react-server" };

test("likes a post, and shows 404 for a missing one", async () => {
  const { request, pageProps } = routeRequest("/posts/[slug]", { url: "/posts/hello" });
  await renderServer(<PostPage {...pageProps} />, { request });
  await userEvent.click(screen.getByRole("button", { name: "Like" }));
  expect(await screen.findByRole("button", { name: "Unlike" })).toBeInTheDocument();
  expect(getLastNextAction()?.revalidatedPaths).toEqual([{ path: "/posts/hello" }]);

  const missing = request.with({ url: "/posts/missing" });
  await expect(
    renderServer(<PostPage {...missing.pageProps} />, { request: missing }),
  ).rejects.toBeNotFound();
});
