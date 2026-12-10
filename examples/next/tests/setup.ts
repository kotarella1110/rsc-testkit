import "@testing-library/jest-dom/vitest";
import { afterAll, afterEach, beforeAll } from "vitest";
import { handlers, server } from "./api.ts";

// MSW runs on the test side and also answers fetch on the server side, which runs in the same process
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterEach(() => {
  server.resetHandlers(...handlers);
  server.events.removeAllListeners();
});
afterAll(() => server.close());
