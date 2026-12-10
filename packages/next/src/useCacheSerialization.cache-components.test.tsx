import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { getLastNextAction, getNextRequests } from "@rsc-testkit/next";
import {
  CopiedArgumentsPage,
  PassThroughPage,
  ReadArgumentPage,
  ReadCapturedPage,
  ResultWithServerComponentPage,
  ReturnInstancePage,
} from "./__tests__/fixtures/UseCacheSerializationPage.tsx" with { env: "react-server" };

test("throws when the function reads an argument React Flight cannot serialize", async () => {
  await expect(renderServer(<ReadArgumentPage />)).rejects.toThrow(/temporary client reference/i);
});

test("throws when the function reads a captured variable React Flight cannot serialize", async () => {
  await expect(renderServer(<ReadCapturedPage />)).rejects.toThrow(/temporary client reference/i);
});

test("throws when the result cannot be serialized by React Flight", async () => {
  await expect(renderServer(<ReturnInstancePage />)).rejects.toThrow(/plain objects/i);
});

test("passes copies of the arguments, so changes inside do not reach the caller", async () => {
  await renderServer(<CopiedArgumentsPage />);
  expect(
    screen.getByText("2 items at 2026-01-02T03:04:05.000Z; outside: 1 items"),
  ).toBeInTheDocument();
});

test("passes children and Server Actions through, and keeps Client Components in the result", async () => {
  await renderServer(<PassThroughPage />);
  expect(screen.getByRole("region", { name: "frame" })).toHaveTextContent("dynamic child");

  await userEvent.click(screen.getByRole("button", { name: "cached clicked 0" }));
  expect(screen.getByRole("button", { name: "cached clicked 1" })).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "Save" }));
  await expect
    .poll(() => getLastNextAction()?.setCookies)
    .toContainEqual(expect.objectContaining({ name: "theme", value: "dark" }));
});

test("renders Server Components in the result inside the call, so their tags belong to its entry", async () => {
  await renderServer(<ResultWithServerComponentPage />);
  expect(screen.getByText("tagged child")).toBeInTheDocument();
  expect(getNextRequests()[0].cacheCalls).toContainEqual(
    expect.objectContaining({ name: "cachedWithChild", tags: ["child"] }),
  );
});
