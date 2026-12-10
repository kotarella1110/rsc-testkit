import { expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { BarrelPage } from "./__fixtures__/BarrelPage.tsx" with { env: "react-server" };

it("renders a component that imports from a barrel whose other modules fail on the server side", async () => {
  await renderServer(<BarrelPage />);
  expect(screen.getByText("from a barrel")).toBeInTheDocument();
});
