import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { renderServer, screen, waitFor } from "@rsc-testkit/react";
import { PROFILE_URL } from "./__fixtures__/profileApi.ts";
import { ProfilePage } from "./__fixtures__/ProfilePage.tsx" with { env: "react-server" };
import { UPLOAD_URL } from "./__tests__/fixtures/uploadApi.ts";
import { UploadPage } from "./__tests__/fixtures/UploadPage.tsx" with { env: "react-server" };

const handlers = [http.get(PROFILE_URL, () => HttpResponse.json({ name: "Ada Lovelace" }))];
const server = setupServer(...handlers);

beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  server.resetHandlers(...handlers);
  server.events.removeAllListeners();
});
afterAll(() => server.close());

describe("MSW started on the test side", () => {
  it("answers fetch in Server Components", async () => {
    await renderServer(<ProfilePage />);
    expect(screen.getByText("name: Ada Lovelace")).toBeInTheDocument();
  });

  it("applies server.use from the test to server-side fetch", async () => {
    server.use(http.get(PROFILE_URL, () => HttpResponse.json({ name: "Grace Hopper" })));
    await renderServer(<ProfilePage />);
    expect(screen.getByText("name: Grace Hopper")).toBeInTheDocument();
  });

  it("answers fetch in Server Actions and the page rendered after the Action reads the new value", async () => {
    let name = "Ada Lovelace";
    server.use(
      http.get(PROFILE_URL, () => HttpResponse.json({ name })),
      http.patch(PROFILE_URL, async ({ request }) => {
        name = ((await request.json()) as { name: string }).name;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderServer(<ProfilePage />);
    await userEvent.type(screen.getByRole("textbox", { name: "Name" }), "Grace Hopper");
    await userEvent.click(screen.getByRole("button", { name: "Rename" }));
    expect(await screen.findByText("name: Grace Hopper")).toBeInTheDocument();
  });

  it("fails the render on a server-side request without a handler with onUnhandledFrame: error", async () => {
    server.resetHandlers(http.get("https://api.example.com/other", () => HttpResponse.json({})));
    const error = await renderServer(<ProfilePage />).catch((caught: unknown) => caught);
    expect(String((error as Error).cause)).toMatch(/\[MSW\]/);
  });

  it("shows headers that the server side adds through server.events", async () => {
    const authorization: (string | null)[] = [];
    server.events.on("request:start", ({ request }) => {
      authorization.push(request.headers.get("authorization"));
    });
    await renderServer(<ProfilePage />, { request: { session: "abc" } });
    expect(authorization).toEqual(["Bearer abc"]);
  });
});

describe("files sent from Server Actions", () => {
  it("sends a File appended to a FormData to the API intact", async () => {
    server.use(
      http.post(UPLOAD_URL, async ({ request }) => {
        const file = (await request.formData()).get("file");
        // The handler runs on the test side, where File is jsdom's and the parsed body holds Node's
        return HttpResponse.text(
          typeof file === "object" && file
            ? `${file.name} (${file.type}): ${await file.text()}`
            : `not a file: ${String(file)}`,
        );
      }),
    );
    await renderServer(<UploadPage />);
    await userEvent.click(screen.getByRole("button", { name: "forward file" }));
    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("api.txt (text/plain): hello api"),
    );
  });
});
