// vi.mock replaces what Client Components import on the test side, such as a browser SDK; the Server Component keeps
// running for real. Replace modules that Server Components import with rsc.mock instead.
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { track } from "./__fixtures__/analytics.ts";
import { ArticlePage } from "./__fixtures__/ArticlePage.tsx" with { env: "react-server" };

vi.mock("./__fixtures__/analytics.ts", () => ({ track: vi.fn<(event: string) => void>() }));

describe("vi.mock for what a Client Component uses", () => {
  it("replaces the SDK the Client Component calls, while the server renders the page as usual", async () => {
    await renderServer(<ArticlePage slug="hello" />);
    expect(screen.getByRole("heading", { name: "Article hello" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Share" }));
    expect(track).toHaveBeenCalledWith("share:hello");
  });
});
