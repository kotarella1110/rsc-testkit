import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderServer, screen, within } from "@rsc-testkit/react";
import { BookList } from "./__fixtures__/BookList.tsx" with { env: "react-server" };

const server = setupServer(
  http.get("https://api.example.com/books", () =>
    HttpResponse.json([
      { title: "Server Components", year: 2023 },
      { title: "Testing React", year: 2021 },
      { title: "React Hooks", year: 2019 },
    ]),
  ),
);
beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
afterAll(() => server.close());

const titles = () =>
  within(screen.getByRole("list"))
    .getAllByRole("listitem")
    .map((item) => item.textContent);

describe("a Client Component given data fetched on the server", () => {
  it("filters and sorts the list it received as props", async () => {
    await renderServer(<BookList />);
    expect(titles()).toEqual([
      "React Hooks (2019)",
      "Testing React (2021)",
      "Server Components (2023)",
    ]);

    await userEvent.type(screen.getByRole("textbox", { name: "Filter" }), "react");
    expect(titles()).toEqual(["React Hooks (2019)", "Testing React (2021)"]);

    await userEvent.click(screen.getByRole("button", { name: "Newest first" }));
    expect(titles()).toEqual(["Testing React (2021)", "React Hooks (2019)"]);
  });
});
