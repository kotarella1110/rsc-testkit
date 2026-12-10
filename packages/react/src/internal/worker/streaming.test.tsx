import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { SlowPage } from "../../__tests__/fixtures/SlowPage.tsx" with { env: "react-server" };
import { SlowRoot } from "../../__tests__/fixtures/SlowRoot.tsx" with { env: "react-server" };

test("resolves Suspense boundaries before rendering by default", async () => {
  await renderServer(<SlowPage />);
  expect(screen.getByText("slow done")).toBeInTheDocument();
  expect(screen.queryByText("loading slow")).not.toBeInTheDocument();
});

test("shows the Suspense fallback before the content with streaming", async () => {
  await renderServer(<SlowPage />, { streaming: true });
  expect(await screen.findByText("loading slow")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "fast" })).toBeInTheDocument();
  expect(await screen.findByText("slow done")).toBeInTheDocument();
});

test("shows the streaming fallback at the top until the root arrives", async () => {
  await renderServer(<SlowRoot />, {
    streaming: { fallback: <p>loading page</p> },
  });
  expect(screen.getByText("loading page")).toBeInTheDocument();
  expect(await screen.findByText("root done")).toBeInTheDocument();
  expect(screen.queryByText("loading page")).not.toBeInTheDocument();
});
