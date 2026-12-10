import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer, rsc } from "@rsc-testkit/react";
import { UserPage } from "../../__tests__/fixtures/UserPage.tsx" with { env: "react-server" };

rsc.mock(import("../../__tests__/fixtures/db.ts"), async (importOriginal) => {
  const actual = await importOriginal();
  return {
    getUser: async () => ({ name: `${(await actual.getUser()).name}+wrapped` }),
  };
});

test("takes an import() and wraps the real module with importOriginal", async () => {
  await renderServer(<UserPage />);
  expect(screen.getByText("user: real+wrapped / theme: none")).toBeInTheDocument();
});
