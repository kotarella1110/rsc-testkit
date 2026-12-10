import { afterEach, expect, test } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderServer } from "@rsc-testkit/react";
import { ApiPage } from "./__tests__/fixtures/ApiPage.tsx" with { env: "react-server" };
import { submitGate } from "./__tests__/fixtures/submitGate.ts";

afterEach(() => {
  submitGate.submitted.length = 0;
  submitGate.release = undefined;
});

test("permanentRedirect() becomes a 308 replace", async () => {
  const rendering = renderServer(<ApiPage mode="permanentRedirect" />);
  await expect(rendering).rejects.toRedirectTo("/items/permanent", {
    type: "replace",
    status: 308,
  });
});

test("unstable_rethrow() rethrows Next.js errors", async () => {
  await expect(renderServer(<ApiPage mode="rethrow" />)).rejects.toBeNotFound();
});

test("renders as is when notFound() is caught without unstable_rethrow()", async () => {
  await renderServer(<ApiPage mode="swallow" />);
  expect(screen.getByText(/^browser: /)).toBeInTheDocument();
});

test("unstable_noStore() and connection() do not throw during render and userAgent() reads headers()", async () => {
  await renderServer(<ApiPage />, {
    request: {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
    },
  });
  expect(screen.getByText("browser: Chrome")).toBeInTheDocument();
});

test("useFormStatus is pending until the form's Server Action finishes", async () => {
  await renderServer(<ApiPage />);
  await userEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(await screen.findByRole("button", { name: "Sending" })).toBeInTheDocument();
  await waitFor(() => expect(submitGate.release).toBeDefined());
  submitGate.release?.();
  expect(await screen.findByRole("button", { name: "Send" })).toBeInTheDocument();
  expect(submitGate.submitted).toEqual(["hello"]);
});
