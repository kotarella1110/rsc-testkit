import { expect, test } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { QuickPage } from "./__fixtures__/QuickPage.tsx" with { env: "react-server" };
import { SlowToLoadPage } from "./__fixtures__/SlowToLoadPage.tsx" with { env: "react-server" };

test.fails("times out while the server module is still loading", { timeout: 100 }, async () => {
  await renderServer(<SlowToLoadPage />);
  expect(screen.getByText("slow page")).toBeInTheDocument();
});

test("does not let the timed-out render reach the next test", async () => {
  await new Promise((resolve) => setTimeout(resolve, 600));
  expect(document.body.textContent).toBe("");
  await renderServer(<QuickPage />);
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(screen.getByText("quick page")).toBeInTheDocument();
  expect(screen.queryByText("slow page")).not.toBeInTheDocument();
});
