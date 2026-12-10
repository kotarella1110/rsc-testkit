import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { GuestbookPage } from "../src/app/GuestbookPage.tsx" with { env: "react-server" };

describe("Server Actions from a form", () => {
  it("runs the action with useActionState, shows pending with useFormStatus and renders the page again", async () => {
    await renderServer(<GuestbookPage title="Guestbook" />);
    await userEvent.type(screen.getByRole("textbox", { name: "Message" }), "Hi there");
    const submit = userEvent.click(screen.getByRole("button", { name: "Post" }));
    expect(await screen.findByRole("button", { name: "Posting..." })).toBeDisabled();
    await submit;
    expect(await screen.findByRole("status")).toHaveTextContent('Posted "Hi there"');
    expect(await screen.findByText("Hi there")).toBeInTheDocument();
    expect(await screen.findByText("3 messages")).toBeInTheDocument();
  });

  it("returns a validation message from the action", async () => {
    await renderServer(<GuestbookPage title="Guestbook" />);
    await userEvent.click(screen.getByRole("button", { name: "Post" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Write a message first");
  });
});
