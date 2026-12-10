// A Client Component on its own needs no server: render it with RTL's render. A Client Component that needs the
// Contexts of an adapter (the Next.js router, for one) is rendered inside a Server Component with renderServer.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Counter } from "../src/app/Counter.tsx";

describe("a Client Component on its own", () => {
  it("renders with RTL's render, without a server", async () => {
    render(<Counter initial={1} />);
    await userEvent.click(screen.getByRole("button", { name: "Clicked 1 times" }));
    expect(screen.getByRole("button", { name: "Clicked 2 times" })).toBeInTheDocument();
  });
});
