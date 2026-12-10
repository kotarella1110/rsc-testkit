import { expect, test } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { ActionPage } from "../../__tests__/fixtures/ActionPage.tsx" with { env: "react-server" };
import { UploadPage } from "../../__tests__/fixtures/UploadPage.tsx" with { env: "react-server" };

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

test("passes a File argument to a Server Action as Node's File", async () => {
  await renderServer(<UploadPage />);
  await userEvent.click(screen.getByRole("button", { name: "upload file" }));
  await waitFor(() =>
    expect(screen.getByRole("status").textContent).toBe("note.txt (text/plain): hello file"),
  );
});

test("passes a FormData holding a File to a Server Action as Node's File", async () => {
  await renderServer(<UploadPage />);
  await userEvent.click(screen.getByRole("button", { name: "upload form data" }));
  await waitFor(() =>
    expect(screen.getByRole("status").textContent).toBe("form.txt (text/plain): hello form"),
  );
});

// jsdom builds the FormData of a form from the files it holds itself, and userEvent.upload sets them only on the input's files property
test.fails("passes a file chosen with userEvent.upload in a form", async () => {
  await renderServer(<UploadPage />);
  await userEvent.upload(screen.getByLabelText("file"), new File(["chosen"], "chosen.txt"));
  await userEvent.click(screen.getByRole("button", { name: "upload chosen file" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/^chosen\.txt/), {
    timeout: 500,
  });
});
