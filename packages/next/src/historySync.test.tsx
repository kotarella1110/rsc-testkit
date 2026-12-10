import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getNextNavigations, getNextRequests } from "@rsc-testkit/next";
import { ShallowUrlPage } from "./__tests__/fixtures/ShallowUrlPage.tsx" with {
  env: "react-server",
};

test("usePathname and useSearchParams follow history.replaceState and pushState made outside the router", async () => {
  await renderServer(<ShallowUrlPage />, { request: { url: "/search?q=initial" } });
  expect(screen.getByText("location: /search?q=initial")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "replace" }));
  expect(await screen.findByText("location: /search?q=replaced")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "push" }));
  expect(await screen.findByText("location: /other?q=pushed")).toBeInTheDocument();
});

test("shallow URL updates are neither navigations nor requests to the server", async () => {
  await renderServer(<ShallowUrlPage />, { request: { url: "/search?q=initial" } });
  await userEvent.click(screen.getByRole("button", { name: "replace" }));
  await screen.findByText("location: /search?q=replaced");
  expect(getNextNavigations()).toEqual([]);
  expect(getNextRequests().map((record) => record.phase)).toEqual(["render"]);
});
