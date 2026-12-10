import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import AccountPage from "../app/account/page.tsx" with { env: "react-server" };

describe("cookies() and headers() from next/headers", () => {
  it("read the cookies and headers passed in request", async () => {
    await renderServer(<AccountPage />, {
      request: { cookies: { session: "ada" }, headers: { "user-agent": "Vitest" } },
    });
    expect(screen.getByText("Signed in as ada")).toBeInTheDocument();
    expect(screen.getByText("Browser: Vitest")).toBeInTheDocument();
  });

  it("are empty without request, so the page redirects", async () => {
    await expect(renderServer(<AccountPage />)).rejects.toRedirectTo("/login");
  });
});
