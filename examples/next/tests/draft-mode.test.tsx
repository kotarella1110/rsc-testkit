import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import PreviewPage from "../app/preview/page.tsx" with { env: "react-server" };

describe("draftMode()", () => {
  it("is turned on by the cookie that draftMode().enable() sets in a Server Action", async () => {
    await renderServer(<PreviewPage />);
    expect(screen.getByText("Draft mode: off")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Preview drafts" }));
    expect(await screen.findByText("Draft mode: on")).toBeInTheDocument();
  });
});
