import { expect, test } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { getLastNextAction } from "@rsc-testkit/next";
import { nextIsAtLeast } from "./__tests__/nextVersion.ts";
import { CachePage } from "./__tests__/fixtures/CachePage.tsx" with { env: "react-server" };

function shownItems() {
  return screen.getAllByText(/^items v/)[0].textContent;
}

async function click(label: string) {
  await userEvent.click(screen.getByRole("button", { name: label }));
  return screen.findByRole("status", { name: label });
}

test("unstable_cache reuses results across renders in the same test file", async () => {
  const view = await renderServer(<CachePage />);
  const first = shownItems();
  await view.refresh();
  expect(shownItems()).toBe(first);
  await renderServer(<CachePage />);
  expect(screen.getAllByText(first)).toHaveLength(2);
});

test("updateTag in an Action drops unstable_cache results and the re-render in the same response fetches again", async () => {
  await renderServer(<CachePage />);
  const before = shownItems();
  await click("read");
  expect(shownItems()).toBe(before);
  // Next.js keeps an entry when updateTag runs in the same millisecond the entry was written
  await new Promise((resolve) => setTimeout(resolve, 2));
  await click("update");
  await waitFor(() => expect(shownItems()).not.toBe(before));
});

test.runIf(nextIsAtLeast("16.5.0"))(
  "updateTag after an Action returns, while its response streams, drops unstable_cache results when the response closes, as Next.js does",
  async () => {
    const view = await renderServer(<CachePage />);
    const before = shownItems();
    await new Promise((resolve) => setTimeout(resolve, 2));
    expect(await click("update while responding")).toHaveTextContent("updated");
    expect(getLastNextAction()?.rerendered).toBe(false);
    await getLastNextAction()?.after;
    await view.refresh();
    expect(shownItems()).not.toBe(before);
  },
);

test('does not reuse results of the tag in the re-render after revalidateTag(tag, "max") in an Action, as Next.js does', async () => {
  await renderServer(<CachePage />);
  const before = shownItems();
  await new Promise((resolve) => setTimeout(resolve, 2));
  await click("revalidate");
  await waitFor(() => expect(shownItems()).not.toBe(before));
});
