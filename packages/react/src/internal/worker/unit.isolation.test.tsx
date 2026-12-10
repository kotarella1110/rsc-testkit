import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer, rsc } from "@rsc-testkit/react";
import { Counted } from "../../__tests__/fixtures/Counted.tsx" with { env: "react-server" };
import { UserPage } from "../../__tests__/fixtures/UserPage.tsx" with { env: "react-server" };

test("re-evaluates server modules for every test with serverIsolation: test", async () => {
  await renderServer(<Counted label="first" />);
  expect(screen.getByText("first: 1")).toBeInTheDocument();
});

test("does not keep the state of the previous test", async () => {
  await renderServer(<Counted label="second" />);
  expect(screen.getByText("second: 1")).toBeInTheDocument();
});

test("accepts rsc.mock inside a test with serverIsolation: test", async () => {
  rsc.mock("../../__tests__/fixtures/db", () => ({
    getUser: async () => ({ name: "per test" }),
  }));
  await renderServer(<UserPage />);
  expect(screen.getByText("user: per test / theme: none")).toBeInTheDocument();
});
