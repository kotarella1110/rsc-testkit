import { waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getNextNavigations, getNextRequests, routeRequest } from "@rsc-testkit/next";
import { pageEffectLog } from "./__tests__/fixtures/PageNavigation.tsx";
import { PageNavigationPage } from "./__tests__/fixtures/PageNavigationPage.tsx" with {
  env: "react-server",
};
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

beforeEach(() => {
  pageEffectLog.length = 0;
});

test("history.pushState in the same transition as router.replace waits for the rerender with the new URL", async () => {
  const { request, pageProps } = routeRequest("/items", { url: "/items?page=1" });
  const view = await renderServer(<PageNavigationPage {...pageProps} />, { request });
  await userEvent.click(screen.getByRole("button", { name: "next page" }));
  await waitFor(() =>
    expect(getNextNavigations()).toEqual([
      { type: "replace", url: "/items?page=2", scroll: false },
    ]),
  );
  expect(screen.getByText("location: /items?page=1")).toBeInTheDocument();
  const next = request.with({ url: "/items?page=2" });
  await view.rerender(<PageNavigationPage {...next.pageProps} />, { request: next });
  expect(await screen.findByText("location: /items?page=2")).toBeInTheDocument();
  expect(pageEffectLog).toEqual([1, 2]);
});
