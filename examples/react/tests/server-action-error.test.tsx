import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, rsc, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "../src/app/GuestbookPage.tsx" with { env: "react-server" };

rsc.mock(import("../src/app/db.ts"), async (importOriginal) => ({
  ...(await importOriginal()),
  likeMessage: async () => {
    throw new Error("Likes are closed");
  },
}));

describe("errors thrown by Server Actions", () => {
  it("reach the code that called the action", async () => {
    await renderServer(<GuestbookPage title="Guestbook" />);
    await userEvent.click(screen.getByRole("button", { name: "Like (0)" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Likes are closed");
  });
});
