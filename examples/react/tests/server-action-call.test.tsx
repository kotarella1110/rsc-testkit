import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "../src/app/GuestbookPage.tsx" with { env: "react-server" };

describe("Server Actions called from event handlers", () => {
  it("returns the value of the action to the Client Component", async () => {
    await renderServer(<GuestbookPage title="Guestbook" />);
    await userEvent.click(screen.getByRole("button", { name: "Like (2)" }));
    expect(await screen.findByRole("button", { name: "Like (3)" })).toBeInTheDocument();
  });

  it("renders the page again after the action", async () => {
    await renderServer(<GuestbookPage title="Guestbook" />);
    await userEvent.click(screen.getByRole("button", { name: "Delete message 1" }));
    expect(await screen.findByText("1 messages")).toBeInTheDocument();
    expect(screen.queryByText("Hello from the server")).not.toBeInTheDocument();
  });
});
