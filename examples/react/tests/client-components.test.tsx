import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { ProfileCard } from "../src/app/ProfileCard.tsx" with { env: "react-server" };

describe("Client Components inside a Server Component", () => {
  it("keeps state and handles clicks like any React component", async () => {
    await renderServer(<ProfileCard name="Ada" visits={0} />);
    await userEvent.click(screen.getByRole("button", { name: "Clicked 0 times" }));
    await userEvent.click(screen.getByRole("button", { name: "Clicked 1 times" }));
    expect(screen.getByRole("button", { name: "Clicked 2 times" })).toBeInTheDocument();
  });
});
