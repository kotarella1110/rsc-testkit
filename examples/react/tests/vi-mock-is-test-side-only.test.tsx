// vi.mock only replaces modules on the test side (Client Components). Server Components run on the server side,
// which vi.mock does not reach; use rsc.mock for server modules.
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { ProfileCard } from "../src/app/ProfileCard.tsx" with { env: "react-server" };

vi.mock("../src/app/Counter.tsx", () => ({
  Counter: ({ initial }: { initial: number }) => <span>Mocked counter at {initial}</span>,
}));

describe("vi.mock", () => {
  it("replaces the Client Component on the test side", async () => {
    await renderServer(<ProfileCard name="Ada" visits={5} />);
    expect(screen.getByText("Mocked counter at 5")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    await userEvent.click(screen.getByText("Mocked counter at 5"));
  });

  it("does not replace the Server Component itself", async () => {
    await renderServer(<ProfileCard name="Ada" visits={5} />);
    expect(screen.getByRole("heading", { name: "Ada" })).toBeInTheDocument();
  });
});
