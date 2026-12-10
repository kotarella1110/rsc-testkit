import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer, rsc } from "@rsc-testkit/react";
import { Counted } from "../../__tests__/fixtures/Counted.tsx" with { env: "react-server" };
import { UserPage } from "../../__tests__/fixtures/UserPage.tsx" with { env: "react-server" };

test("keeps server module state across tests in a file by default", async () => {
  await renderServer(<Counted label="first" />);
  expect(screen.getByText("first: 1")).toBeInTheDocument();
});

test("still has the state in the next test of the same file", async () => {
  await renderServer(<Counted label="second" />);
  expect(screen.getByText("second: 2")).toBeInTheDocument();
});

test("re-evaluates server modules after rsc.resetModules and accepts rsc.mock again", async () => {
  rsc.resetModules();
  rsc.mock("../../__tests__/fixtures/db", () => ({
    getUser: async () => ({ name: "after reset" }),
  }));
  await renderServer(<Counted label="third" />);
  expect(screen.getByText("third: 1")).toBeInTheDocument();
  await renderServer(<UserPage />);
  expect(screen.getByText("user: after reset / theme: none")).toBeInTheDocument();
});
