import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { NextRuntime } from "./__tests__/fixtures/NextRuntime.tsx" with { env: "react-server" };

test("next is not externalized on the rsc side and Vite transforms it with the react-server condition", async () => {
  await renderServer(<NextRuntime />);
  expect(screen.getByText("transformed")).toBeInTheDocument();
});
