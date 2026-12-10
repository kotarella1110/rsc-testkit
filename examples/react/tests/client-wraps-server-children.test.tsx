import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { FaqPage } from "./__fixtures__/FaqPage.tsx" with { env: "react-server" };

describe("a Client Component wrapping Server Component children", () => {
  it("receives the children already rendered on the server, and opens and closes them on the client", async () => {
    await renderServer(<FaqPage />);
    const answer = screen.getByText("Orders ship within 3 days.");
    // Rendered on the server even while the accordion is closed
    expect(answer).not.toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: "Shipping" }));
    expect(answer).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Shipping" }));
    expect(answer).not.toBeVisible();
  });
});
