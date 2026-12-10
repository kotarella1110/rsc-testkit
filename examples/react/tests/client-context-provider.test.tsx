import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { SettingsPage } from "./__fixtures__/SettingsPage.tsx" with { env: "react-server" };

describe("a Client Context provider inside a Server Component", () => {
  it("gives its Context to the Client Components below it", async () => {
    await renderServer(<SettingsPage />);
    expect(screen.getByRole("heading", { name: "Settings" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Theme: light" }));
    expect(screen.getByRole("button", { name: "Theme: dark" })).toBeInTheDocument();
  });
});
