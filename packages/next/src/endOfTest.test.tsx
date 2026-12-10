import { expect, test } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { getNextRequests } from "@rsc-testkit/next";
import { CookiePage } from "./__tests__/fixtures/CookiePage.tsx" with { env: "react-server" };
import { RouterPage } from "./__tests__/fixtures/RouterPage.tsx" with { env: "react-server" };

// Each pair: the first test ends without waiting for what it started, the second checks it did not reach its records

test("ends without waiting for router.refresh()", async () => {
  await renderServer(<RouterPage />, { request: { url: "/leaked" } });
  fireEvent.click(screen.getByRole("button", { name: "refresh" }));
  expect(screen.getByText("pathname: /leaked")).toBeInTheDocument();
});

test("does not get the refresh of the previous test in its records", async () => {
  await renderServer(<RouterPage />, { request: { url: "/own" } });
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(getNextRequests().map((record) => record.phase)).toEqual(["render"]);
});

test("ends without waiting for a Server Action", async () => {
  await renderServer(<CookiePage />);
  fireEvent.click(screen.getByRole("button", { name: "revalidate" }));
  expect(getNextRequests()[0].phase).toBe("render");
});

test("does not get the Server Action of the previous test in its records", async () => {
  await renderServer(<RouterPage />, { request: { url: "/own" } });
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(getNextRequests().map((record) => record.phase)).toEqual(["render"]);
});
