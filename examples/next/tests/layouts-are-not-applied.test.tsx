// renderServer renders the component it is given. Layouts (app/layout.tsx) are not wrapped around pages
// automatically; render a layout on its own with layoutProps as layout-and-segments.test.tsx does, and check the
// assembled page in E2E tests.
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import HomePage from "../app/page.tsx" with { env: "react-server" };

describe("rendering a page", () => {
  it("does not include the root layout", async () => {
    await renderServer(<HomePage />);
    expect(screen.getByRole("heading", { name: "Example Blog" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Main" })).not.toBeInTheDocument();
  });
});
