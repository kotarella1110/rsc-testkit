import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "../src/app/GuestbookPage.tsx" with { env: "react-server" };

describe("Suspense", () => {
  it("waits for every Suspense boundary by default (streaming: false)", async () => {
    await renderServer(<GuestbookPage title="Guestbook" />);
    expect(screen.queryByText("Counting messages...")).not.toBeInTheDocument();
    expect(screen.getByText("2 messages")).toBeInTheDocument();
  });

  it("shows fallbacks first and the content as it streams in with streaming", async () => {
    await renderServer(<GuestbookPage title="Guestbook" />, {
      streaming: { fallback: <p>Loading page...</p> },
    });
    expect(await screen.findByText("Counting messages...")).toBeInTheDocument();
    expect(await screen.findByText("2 messages")).toBeInTheDocument();
  });
});
