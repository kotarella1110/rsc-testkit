import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { WeatherCard } from "../src/app/WeatherCard.tsx" with { env: "react-server" };

const API = "https://api.example.com";
const handlers = [
  http.get(`${API}/preferences`, () => HttpResponse.json({ city: "Tokyo" })),
  http.get(`${API}/weather`, ({ request }) =>
    HttpResponse.json({ city: new URL(request.url).searchParams.get("city"), temperature: 20 }),
  ),
];
const server = setupServer(...handlers);

// MSW 3 calls the option onUnhandledFrame (onUnhandledRequest in MSW 2)
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  server.resetHandlers(...handlers);
  server.events.removeAllListeners();
});
afterAll(() => server.close());

describe("MSW answers fetch on the server side", () => {
  it("answers fetch in Server Components", async () => {
    await renderServer(<WeatherCard />);
    expect(screen.getByText("Tokyo: 20°C")).toBeInTheDocument();
  });

  it("applies server.use in the test", async () => {
    server.use(
      http.get(`${API}/weather`, () => HttpResponse.json({ city: "Tokyo", temperature: -5 })),
    );
    await renderServer(<WeatherCard />);
    expect(screen.getByText("Tokyo: -5°C")).toBeInTheDocument();
  });

  it("answers the PATCH of a Server Action, and the page rendered after it reads the new value", async () => {
    let city = "Tokyo";
    server.use(
      http.get(`${API}/preferences`, () => HttpResponse.json({ city })),
      http.patch(`${API}/preferences`, async ({ request }) => {
        city = ((await request.json()) as { city: string }).city;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderServer(<WeatherCard />);
    await userEvent.type(screen.getByRole("textbox", { name: "City" }), "Osaka");
    await userEvent.click(screen.getByRole("button", { name: "Change city" }));
    expect(await screen.findByText("Osaka: 20°C")).toBeInTheDocument();
  });

  it("fails the render on a request without a handler", async () => {
    server.resetHandlers(handlers[0]);
    const error = await renderServer(<WeatherCard />).catch((caught: unknown) => caught);
    expect(String((error as Error).cause)).toMatch(/\[MSW\]/);
  });

  it("shows the headers the server side adds through server.events", async () => {
    const authorization: (string | null)[] = [];
    server.events.on("request:start", ({ request }) => {
      authorization.push(request.headers.get("authorization"));
    });
    await renderServer(<WeatherCard />);
    expect(authorization).toEqual(["Bearer test-key", "Bearer test-key"]);
  });
});
