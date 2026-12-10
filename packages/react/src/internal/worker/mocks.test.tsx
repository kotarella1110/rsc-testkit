import { beforeEach, expect, test, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer, rsc } from "@rsc-testkit/react";
import { UserPage } from "../../__tests__/fixtures/UserPage.tsx" with { env: "react-server" };

const getUser = vi.fn<(id: number) => Promise<{ name: string }>>();
rsc.mock("../../__tests__/fixtures/db", () => ({ getUser }));

beforeEach(() => getUser.mockReset());

test("replaces a server module given by a relative path with vi.fn and changes the value per test", async () => {
  getUser.mockResolvedValue({ name: "alice" });
  await renderServer(<UserPage />);
  expect(screen.getByText("user: alice / theme: none")).toBeInTheDocument();
  expect(getUser).toHaveBeenCalledTimes(1);
});

test("reads the request option on the server", async () => {
  getUser.mockResolvedValue({ name: "bob" });
  await renderServer(<UserPage />, { request: { theme: "dark" } });
  expect(screen.getByText("user: bob / theme: dark")).toBeInTheDocument();
});

test("throws when rsc.mock is called after the first render", () => {
  expect(() => rsc.mock("../../__tests__/fixtures/data", () => ({}))).toThrow(
    /was called after the first renderServer\(\) in this file/,
  );
});
