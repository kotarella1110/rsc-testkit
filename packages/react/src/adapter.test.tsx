import { expect, test } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { renderAfterActionLog, requestLog, sessionLog } from "./__tests__/adapter/requestLog.ts";
import { ExposedError } from "./__tests__/adapter/clientSetup.tsx";
import { Failing } from "./__tests__/fixtures/Failing.tsx" with { env: "react-server" };
import { HookPage } from "./__tests__/fixtures/HookPage.tsx" with { env: "react-server" };
import { Greeting } from "./__tests__/fixtures/Greeting.tsx" with { env: "react-server" };

test("wrapRequest receives the request and wraps the server render", async () => {
  requestLog.length = 0;
  await renderServer(<Greeting name="log" />, { request: { label: "first" } });
  expect(requestLog).toEqual(["first"]);
});

test("wrapUI wraps the rendered tree", async () => {
  await renderServer(<Greeting name="wrap" />, { request: { wrapped: true } });
  expect(
    within(screen.getByRole("region", { name: "wrapped" })).getByText("wrap: set by setupFiles"),
  ).toBeInTheDocument();
});

test("refresh passed to wrapUI renders again on the server with the same props", async () => {
  sessionLog.length = 0;
  await renderServer(<Greeting name="controls" />, {
    request: { wrapped: true },
  });
  await userEvent.click(screen.getByRole("button", { name: "adapter refresh" }));
  await waitFor(() =>
    expect(sessionLog.map((request) => request.phase)).toEqual(["render", "render"]),
  );
  expect(sessionLog[1].renderKey).toBe(sessionLog[0].renderKey);
});

test("mapError turns the digest added by onError into another error", async () => {
  await expect(renderServer(<Failing message="EXPOSED:render" />)).rejects.toEqual(
    expect.objectContaining({ code: "render", phase: "render" }),
  );
  await expect(renderServer(<Failing message="EXPOSED:render" />)).rejects.toBeInstanceOf(
    ExposedError,
  );
});

test("prepareRenderAfterAction decides whether to render after an Action", async () => {
  await renderServer(<HookPage />);
  expect(screen.getByText("server count: 0")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "no refresh" }));
  expect(await screen.findByRole("status", { name: "no refresh" })).toHaveTextContent("no-refresh");
  expect(screen.getByText("server count: 0")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "refresh" }));
  expect(await screen.findByText("server count: 2")).toBeInTheDocument();
});

test("Server Action errors also reach the caller through mapError", async () => {
  await renderServer(<HookPage />);
  await userEvent.click(screen.getByRole("button", { name: "exposed" }));
  expect(await screen.findByRole("status", { name: "exposed" })).toHaveTextContent(
    "ExposedError: exposed action (action)",
  );
});

test("renders after an Action within the same request as the Action", async () => {
  sessionLog.length = 0;
  await renderServer(<HookPage />);
  const before = Number(screen.getByText(/^server count: /).textContent?.slice(14));
  await userEvent.click(screen.getByRole("button", { name: "refresh" }));
  expect(await screen.findByText(`server count: ${before + 1}`)).toBeInTheDocument();
  expect(sessionLog.map((request) => request.phase)).toEqual(["render", "action"]);
});

test("wrapRequest and prepareRenderAfterAction share one renderKey per renderServer call", async () => {
  sessionLog.length = 0;
  renderAfterActionLog.length = 0;
  const view = await renderServer(<HookPage />);
  await userEvent.click(screen.getByRole("button", { name: "refresh" }));
  await screen.findByRole("status", { name: "refresh" });
  await view.refresh();
  await renderServer(<HookPage />);
  expect(sessionLog.map((request) => request.phase)).toEqual([
    "render",
    "action",
    "render",
    "render",
  ]);
  const [first, action, refreshed, second] = sessionLog;
  expect(action.renderKey).toBe(first.renderKey);
  expect(refreshed.renderKey).toBe(first.renderKey);
  expect(second.renderKey).not.toBe(first.renderKey);
  expect(renderAfterActionLog).toEqual([action]);
});
