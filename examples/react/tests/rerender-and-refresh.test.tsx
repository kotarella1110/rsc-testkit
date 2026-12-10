import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { ProfileCard } from "../src/app/ProfileCard.tsx" with { env: "react-server" };
import { VisitCounter } from "../src/app/VisitCounter.tsx" with { env: "react-server" };

describe("rendering again on the server", () => {
  it("rerender renders the component again with new props and keeps client state", async () => {
    const view = await renderServer(<ProfileCard name="Ada" visits={0} />);
    await userEvent.click(screen.getByRole("button", { name: "Clicked 0 times" }));
    await view.rerender(<ProfileCard name="Grace" visits={0} />);
    expect(screen.getByRole("heading", { name: "Grace" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clicked 1 times" })).toBeInTheDocument();
  });

  it("refresh renders again on the server with the same props", async () => {
    const view = await renderServer(<VisitCounter />);
    expect(screen.getByText("Visited 1 times")).toBeInTheDocument();
    await view.refresh();
    expect(screen.getByText("Visited 2 times")).toBeInTheDocument();
  });
});
