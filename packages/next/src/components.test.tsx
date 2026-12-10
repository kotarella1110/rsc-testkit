import { afterEach, expect, test, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { getNextNavigations } from "@rsc-testkit/next";
import { ComponentsPage } from "./__tests__/fixtures/ComponentsPage.tsx" with {
  env: "react-server",
};
import { failures } from "./__tests__/fixtures/failures.ts";

afterEach(() => {
  failures.failing = false;
});

function rendersShown() {
  return Number(screen.getByText(/^renders: /).textContent?.slice(9));
}

test("next/link in a Server Component renders as a Client Component and clicks are recorded without navigating", async () => {
  await renderServer(<ComponentsPage />);
  const link = screen.getByRole("link", { name: "server link" });
  expect(link).toHaveAttribute("href", "/from-server");
  await userEvent.click(link);
  expect(getNextNavigations()).toEqual([{ type: "push", url: "/from-server", scroll: true }]);
});

test("clicks on next/link in a Client Component are recorded and useLinkStatus works", async () => {
  await renderServer(<ComponentsPage />);
  expect(screen.getByText("idle")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("link", { name: /client link/ }));
  expect(getNextNavigations()).toEqual([{ type: "push", url: "/from-client", scroll: false }]);
});

test("next/form calls a function action", async () => {
  await renderServer(<ComponentsPage />);
  await userEvent.click(screen.getByRole("button", { name: "search" }));
  expect(await screen.findByText("submitted: hello")).toBeInTheDocument();
});

test("next/image builds srcset from images in next.config", async () => {
  await renderServer(<ComponentsPage />);
  expect(screen.getByRole("img", { name: "photo" })).toHaveAttribute(
    "srcset",
    expect.stringContaining("/_next/image?url=%2Fphoto.png&w=111&q=75"),
  );
});

test("next/script inserts an afterInteractive script with its src after hydration", async () => {
  await renderServer(<ComponentsPage />);
  await waitFor(() =>
    expect(document.getElementById("external-script")).toHaveAttribute(
      "src",
      "https://cdn.example.com/widget.js",
    ),
  );
});

test("next/dynamic shows the loading component until the module loads", async () => {
  await renderServer(<ComponentsPage />);
  fireEvent.click(screen.getByRole("button", { name: "show dynamic" }));
  expect(screen.getByText("dynamic loading")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText("dynamic loading")).not.toBeInTheDocument());
  expect(screen.getAllByText("lazy loaded")).toHaveLength(2);
});

test("useLinkStatus stays idle because nothing navigates", async () => {
  await renderServer(<ComponentsPage />);
  await userEvent.click(screen.getByRole("link", { name: /client link/ }));
  expect(screen.getByText("idle")).toBeInTheDocument();
});

test("next/script inserts the script, and next/dynamic and useOffline work", async () => {
  await renderServer(<ComponentsPage />);
  expect(await screen.findByText("lazy loaded")).toBeInTheDocument();
  expect(screen.getByText("offline: false")).toBeInTheDocument();
  // jsdom does not run scripts by default, so only the insertion is checked
  await waitFor(() =>
    expect(document.getElementById("inline-script")).toHaveTextContent(
      "window.__scriptRan = true;",
    ),
  );
});

test("retry() of catchError renders again on the server and re-renders the children", async () => {
  failures.failing = true;
  vi.spyOn(console, "error").mockImplementation(() => {});
  await renderServer(<ComponentsPage />);
  expect(screen.getByText("caught: flaky failed")).toBeInTheDocument();
  const before = rendersShown();
  failures.failing = false;
  await userEvent.click(screen.getByRole("button", { name: "retry" }));
  expect(await screen.findByText("flaky ok")).toBeInTheDocument();
  await waitFor(() => expect(rendersShown()).toBe(before + 1));
});
