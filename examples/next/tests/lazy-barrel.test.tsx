import { expect, test } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { PublishedOn } from "../components/PublishedOn.tsx" with { env: "react-server" };

test("imports one function from a barrel whose other modules only work in Client Components", async () => {
  await renderServer(<PublishedOn date={new Date("2026-01-02T00:00:00Z")} />);
  expect(screen.getByText("Published on 2026-01-02")).toBeInTheDocument();
});
