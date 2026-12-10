// There is no router: navigations are recorded but the target page is not rendered.
// Test each page on its own, or test flows across pages in E2E tests.
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getNextNavigations } from "@rsc-testkit/next";
import HomePage from "../app/page.tsx" with { env: "react-server" };

describe("following a link", () => {
  it("records the navigation and keeps showing the current page", async () => {
    await renderServer(<HomePage />);
    await userEvent.click(screen.getByRole("link", { name: "All posts" }));
    expect(getNextNavigations()).toEqual([{ type: "push", url: "/posts", scroll: true }]);
    expect(screen.getByRole("heading", { name: "Example Blog" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Posts" })).not.toBeInTheDocument();
  });
});
