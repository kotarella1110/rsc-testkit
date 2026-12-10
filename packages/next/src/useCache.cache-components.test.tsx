import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { getNextRequests } from "@rsc-testkit/next";
import {
  CookiesInCachePage,
  NestedCachePage,
  UseCachePage,
} from "./__tests__/fixtures/UseCachePage.tsx" with {
  env: "react-server",
};

test('runs "use cache" functions on every call without storing the result, as in Draft Mode', async () => {
  const view = await renderServer(<UseCachePage />);
  const first = screen.getByText(/^message v/).textContent;
  await view.refresh();
  expect(screen.getByText(/^message v/).textContent).not.toBe(first);
});

test('wraps the exports of a module with a file-level "use cache"', async () => {
  await renderServer(<UseCachePage />);
  expect(screen.getByText("Hello, Ada")).toBeInTheDocument();
});

const FIXTURE = "src/__tests__/fixtures/UseCachePage.tsx";
// The "default" profile of Next.js, used when cacheLife() is not called
const DEFAULT_LIFE = { stale: 300, revalidate: 900, expire: 0xfffffffe, explicit: false };

test("records each call with the function, its tags and the cacheLife() values", async () => {
  await renderServer(<UseCachePage />);
  expect(getNextRequests()[0].cacheCalls).toContainEqual({
    name: "loadMessage",
    location: `${FIXTURE}:7:1`,
    kind: "default",
    parent: undefined,
    tags: ["messages"],
    cacheLife: { stale: 1, revalidate: 2, expire: 3, explicit: true },
  });
});

test("records the exports of a module with a file-level directive under their names", async () => {
  await renderServer(<UseCachePage />);
  expect(getNextRequests()[0].cacheCalls).toContainEqual({
    name: "loadGreeting",
    location: "src/__tests__/fixtures/cachedModule.ts:3:8",
    kind: "default",
    parent: undefined,
    tags: [],
    cacheLife: DEFAULT_LIFE,
  });
});

test('records the kind of "use cache: private"', async () => {
  await renderServer(<UseCachePage />);
  expect(getNextRequests()[0].cacheCalls).toContainEqual(
    expect.objectContaining({ name: "readPrivateTheme", kind: "private" }),
  );
});

test("records the enclosing call, and adds nested tags and shorter lifetimes to it as Next.js does", async () => {
  await renderServer(<NestedCachePage />);
  const calls = getNextRequests()[0].cacheCalls;
  const summary = calls.find((call) => call.name === "loadSummary");
  expect(summary).toEqual({
    name: "loadSummary",
    location: `${FIXTURE}:35:1`,
    kind: "default",
    parent: undefined,
    tags: ["summary", "labels", "messages"],
    cacheLife: { stale: 1, revalidate: 2, expire: 3, explicit: false },
  });
  expect(calls.find((call) => call.name === "loadLabel")).toEqual({
    name: "loadLabel",
    location: `${FIXTURE}:29:1`,
    kind: "default",
    parent: summary,
    tags: ["labels"],
    cacheLife: DEFAULT_LIFE,
  });
  expect(calls.find((call) => call.name === "loadMessage")?.parent).toBe(summary);
});

test("tells apart an anonymous function by its location", async () => {
  await renderServer(<NestedCachePage />);
  expect(getNextRequests()[0].cacheCalls).toContainEqual(
    expect.objectContaining({ name: undefined, location: `${FIXTURE}:42:3` }),
  );
});

test('throws Next\'s error for cookies() inside "use cache"', async () => {
  await expect(
    renderServer(<CookiesInCachePage />, { request: { cookies: { theme: "dark" } } }),
  ).rejects.toThrow(/cookies\(\)/);
});

test('reads draftMode().isEnabled inside "use cache", and cookies() inside "use cache: private"', async () => {
  await renderServer(<UseCachePage />, { request: { cookies: { theme: "dark" } } });
  expect(screen.getByText("draft mode: false")).toBeInTheDocument();
  expect(screen.getByText("private theme: dark")).toBeInTheDocument();
});
