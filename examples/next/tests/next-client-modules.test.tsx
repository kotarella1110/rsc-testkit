import { fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getNextNavigations } from "@rsc-testkit/next";
import HomePage from "../app/page.tsx" with { env: "react-server" };

describe("next/script, next/dynamic, useOffline and useLinkStatus", () => {
  it("inserts next/script tags after hydration without running them", async () => {
    await renderServer(<HomePage />);
    await waitFor(() =>
      expect(document.getElementById("analytics")).toHaveAttribute(
        "src",
        "https://analytics.example.com/script.js",
      ),
    );
  });

  it("shows the loading component of next/dynamic until the module loads", async () => {
    await renderServer(<HomePage />);
    fireEvent.click(screen.getByRole("button", { name: "Show comments" }));
    expect(screen.getByText("Loading comments...")).toBeInTheDocument();
    expect(await screen.findByText("No comments yet")).toBeInTheDocument();
  });

  it("reports online with useOffline, since the adapter does not start Next's connectivity checks", async () => {
    await renderServer(<HomePage />);
    expect(screen.getByText("You are online")).toBeInTheDocument();
  });

  it("keeps useLinkStatus idle, since the click is recorded rather than navigated", async () => {
    await renderServer(<HomePage />);
    await userEvent.click(screen.getByRole("link", { name: "Read the first post" }));
    expect(getNextNavigations()).toEqual([{ type: "push", url: "/posts/hello", scroll: true }]);
    expect(screen.queryByText("(opening)")).not.toBeInTheDocument();
  });
});
