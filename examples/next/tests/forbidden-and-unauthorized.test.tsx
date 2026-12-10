import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import AdminPage from "../app/admin/page.tsx" with { env: "react-server" };

describe("forbidden() and unauthorized() with experimental.authInterrupts", () => {
  it("rejects without a role", async () => {
    await expect(renderServer(<AdminPage />)).rejects.toBeUnauthorized();
  });

  it("rejects a role that is not allowed", async () => {
    await expect(
      renderServer(<AdminPage />, { request: { cookies: { role: "reader" } } }),
    ).rejects.toBeForbidden();
  });

  it("renders for an allowed role", async () => {
    await renderServer(<AdminPage />, { request: { cookies: { role: "admin" } } });
    expect(screen.getByRole("heading", { name: "Admin" })).toBeInTheDocument();
  });
});
