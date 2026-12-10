import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { ThemePage } from "./__tests__/fixtures/ThemePage.tsx" with { env: "react-server" };

test("rerender() renders with a new request, keeping the state of Client Components", async () => {
  const view = await renderServer(<ThemePage />, { request: { theme: "dark", wrapped: true } });
  await userEvent.click(screen.getByRole("button", { name: "count: 0" }));
  await view.rerender(<ThemePage />, { request: { theme: "light", wrapped: true } });
  expect(screen.getByText("theme: light")).toBeInTheDocument();
  expect(screen.getByText("wrapped for light")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "count: 1" })).toBeInTheDocument();
});

test("rerender() without options keeps the request of the previous render", async () => {
  const view = await renderServer(<ThemePage />, { request: { theme: "dark" } });
  await view.rerender(<ThemePage />, { request: { theme: "light" } });
  await view.rerender(<ThemePage />);
  expect(screen.getByText("theme: light")).toBeInTheDocument();
});

test("checkRootProps of adapters sees the root props and the request of renderServer() and rerender()", async () => {
  await expect(
    renderServer(<ThemePage checked="light" />, { request: { theme: "dark" } }),
  ).rejects.toThrow('checked "light" does not fit the request');
  const view = await renderServer(<ThemePage checked="dark" />, { request: { theme: "dark" } });
  await expect(
    view.rerender(<ThemePage checked="dark" />, { request: { theme: "light" } }),
  ).rejects.toThrow('checked "dark" does not fit the request');
  expect(screen.getByText("theme: dark")).toBeInTheDocument();
});
