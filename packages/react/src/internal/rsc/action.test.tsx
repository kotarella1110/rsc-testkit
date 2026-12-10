import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { ActionPage } from "../../__tests__/fixtures/ActionPage.tsx" with { env: "react-server" };

test("returns the value of an inline Server Action passed as a prop and re-renders the server output", async () => {
  await renderServer(<ActionPage />);
  expect(screen.getByText("server count: 0")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "increment" }));
  expect(await screen.findByText("returned: 2")).toBeInTheDocument();
  expect(await screen.findByText("server count: 2")).toBeInTheDocument();
});

test("calls a Server Action imported by a Client Component from a form", async () => {
  await renderServer(<ActionPage />);
  await userEvent.type(screen.getByRole("textbox", { name: "message" }), "hello");
  await userEvent.click(screen.getByRole("button", { name: "send" }));
  expect(await screen.findByText("sent: 1")).toBeInTheDocument();
  expect(await screen.findByRole("listitem")).toHaveTextContent("hello");
});

test("delivers an error thrown by a Server Action to the caller", async () => {
  await renderServer(<ActionPage />);
  await userEvent.click(screen.getByRole("button", { name: "send" }));
  expect(await screen.findByText("error: Cannot send an empty message")).toBeInTheDocument();
});
