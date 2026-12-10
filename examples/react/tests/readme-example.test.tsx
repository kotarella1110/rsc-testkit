import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { renderServer, rsc, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "../src/app/GuestbookPage.tsx" with { env: "react-server" };

const likeMessage = vi.fn<(id: number) => Promise<number>>(async () => 2);
rsc.mock(import("../src/app/db.ts"), async (importOriginal) => ({
  ...(await importOriginal()),
  listMessages: async () => [{ id: 7, text: "Hello", likes: 1 }],
  likeMessage,
}));

test("likes a message through a Server Action", async () => {
  await renderServer(<GuestbookPage title="Guestbook" />);
  await userEvent.click(screen.getByRole("button", { name: "Like (1)" }));
  expect(await screen.findByRole("button", { name: "Like (2)" })).toBeInTheDocument();
  expect(likeMessage).toHaveBeenCalledWith(7);
});
