import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { getNextNavigations } from "@rsc-testkit/next";
import { RouterPage } from "./__tests__/fixtures/RouterPage.tsx" with { env: "react-server" };

const fetchSpy = vi.fn<typeof fetch>(globalThis.fetch);
beforeEach(() => {
  vi.stubGlobal("fetch", fetchSpy);
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchSpy.mockClear();
});

function rendersShown() {
  return Number(screen.getByText(/^renders: /).textContent?.slice(9));
}

test("next/navigation hooks read the values of the page at / from Next's Contexts", async () => {
  await renderServer(<RouterPage />);
  expect(screen.getByText("pathname: /")).toBeInTheDocument();
  expect(screen.getByText("search: empty")).toBeInTheDocument();
  expect(screen.getByText("params: {}")).toBeInTheDocument();
  expect(screen.getByText("segments: []")).toBeInTheDocument();
  expect(screen.getByText("segment: null")).toBeInTheDocument();
});

test("router.push and router.replace do not navigate and are recorded in getNextNavigations", async () => {
  await renderServer(<RouterPage />);
  await userEvent.click(screen.getByRole("button", { name: "push" }));
  await userEvent.click(screen.getByRole("button", { name: "replace" }));
  expect(getNextNavigations()).toEqual([
    { type: "push", url: "/items?page=2#top", scroll: true },
    { type: "replace", url: "/items", scroll: false },
  ]);
  expect(screen.getByText("pathname: /")).toBeInTheDocument();
});

test("getNextNavigations is empty again in every test", () => {
  expect(getNextNavigations()).toEqual([]);
});

test("router.refresh() renders again on the server", async () => {
  await renderServer(<RouterPage />);
  const before = rendersShown();
  await userEvent.click(screen.getByRole("button", { name: "refresh" }));
  await waitFor(() => expect(rendersShown()).toBe(before + 1));
});

test("router.prefetch() fetches nothing, as in next dev", async () => {
  await renderServer(<RouterPage />);
  await userEvent.click(screen.getByRole("button", { name: "prefetch" }));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(fetchSpy).not.toHaveBeenCalled();
});
