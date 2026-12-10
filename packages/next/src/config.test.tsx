import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { ConfigPage } from "./__tests__/fixtures/ConfigPage.tsx" with { env: "react-server" };

async function click(label: string) {
  await userEvent.click(screen.getByRole("button", { name: label }));
  return screen.findByRole("status", { name: label });
}

test("env of next.config is readable from process.env on the server and the test side", async () => {
  await renderServer(<ConfigPage />);
  expect(screen.getByText("server: from next.config")).toBeInTheDocument();
  expect(screen.getByText("client: from next.config")).toBeInTheDocument();
});

test("cacheLife() throws without cacheComponents, as in Next.js", async () => {
  await expect(renderServer(<ConfigPage mode="cacheLife" />)).rejects.toThrow(
    "`cacheLife()` is only available with the `cacheComponents` config.",
  );
});

test("the cookie from draftMode().enable() in an Action enables draftMode in the re-render", async () => {
  await renderServer(<ConfigPage />);
  expect(screen.getByText("draft: off")).toBeInTheDocument();
  expect(await click("enable draft")).toHaveTextContent("enabled");
  expect(await screen.findByText("draft: on")).toBeInTheDocument();
  await click("disable draft");
  expect(await screen.findByText("draft: off")).toBeInTheDocument();
});
