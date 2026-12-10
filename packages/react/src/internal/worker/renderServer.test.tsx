import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { Page } from "../../__tests__/fixtures/Page.tsx" with { env: "react-server" };

test("renders an async Server Component and dedupes fetches with cache()", async () => {
  await renderServer(<Page title="hello" />);
  expect(screen.getByRole("heading", { name: "hello" })).toBeInTheDocument();
  expect(screen.getByText("calls: 1")).toBeInTheDocument();
});

test("renders a Client Component with props from a Server Component and updates state on click", async () => {
  await renderServer(<Page title="click" />);
  await userEvent.click(screen.getByRole("button", { name: "count: 41" }));
  expect(await screen.findByRole("button", { name: "count: 42" })).toBeInTheDocument();
});
