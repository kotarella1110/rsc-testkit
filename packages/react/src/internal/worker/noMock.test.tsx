import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { UserPage } from "../../__tests__/fixtures/UserPage.tsx" with { env: "react-server" };

test("does not leak mocks from another file", async () => {
  await renderServer(<UserPage />);
  expect(screen.getByText("user: real / theme: none")).toBeInTheDocument();
});
