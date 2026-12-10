import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "../src/app/GuestbookPage.tsx" with { env: "react-server" };
import { ProfileCard } from "../src/app/ProfileCard.tsx" with { env: "react-server" };

describe("rendering an async Server Component", () => {
  it("renders what the component awaited on the server", async () => {
    await renderServer(<GuestbookPage title="Guestbook" />);
    expect(screen.getByRole("heading", { name: "Guestbook" })).toBeInTheDocument();
    expect(screen.getByText("Hello from the server")).toBeInTheDocument();
  });

  it("passes the props of the root element to the component on the server", async () => {
    await renderServer(<ProfileCard name="Ada" visits={3} />);
    expect(screen.getByRole("heading", { name: "Ada" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clicked 3 times" })).toBeInTheDocument();
  });
});
