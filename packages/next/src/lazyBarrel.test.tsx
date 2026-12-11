import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { nextAdapter } from "./plugin.ts";
import { BarrelPage } from "./__tests__/fixtures/BarrelPage.tsx" with { env: "react-server" };

test("the other modules of a barrel free of side effects are not evaluated, as in Next.js", async () => {
  await renderServer(<BarrelPage />);
  expect(screen.getByText("from a barrel")).toBeInTheDocument();
});

test("the adapter turns server.lazyBarrel on by default", () => {
  expect(nextAdapter().server?.lazyBarrel).toBe(true);
});
