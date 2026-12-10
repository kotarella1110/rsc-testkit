import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderServer, rsc, screen } from "@rsc-testkit/react";
import type { Message } from "../src/app/db.ts";
import { GuestbookPage } from "../src/app/GuestbookPage.tsx" with { env: "react-server" };

// A vi.fn created in the test is shared with the server side, so each test can change what it returns
const listMessages = vi.fn<() => Promise<Message[]>>();

rsc.mock(import("../src/app/db.ts"), async (importOriginal) => ({
  ...(await importOriginal()),
  listMessages,
}));

beforeEach(() => listMessages.mockReset());

describe("rsc.mock replaces modules on the server side", () => {
  it("uses the mocked function in Server Components", async () => {
    listMessages.mockResolvedValue([{ id: 7, text: "From the mock", likes: 1 }]);
    await renderServer(<GuestbookPage title="Guestbook" />);
    expect(screen.getByText("From the mock")).toBeInTheDocument();
    expect(listMessages).toHaveBeenCalled();
  });

  it("keeps the other exports real through importOriginal", async () => {
    listMessages.mockResolvedValue([]);
    await renderServer(<GuestbookPage title="Guestbook" />);
    expect(screen.getByText("0 messages")).toBeInTheDocument();
  });
});
