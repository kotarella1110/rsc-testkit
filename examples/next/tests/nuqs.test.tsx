import { waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { getNextNavigations, routeRequest } from "@rsc-testkit/next";
import SearchPage from "../app/search/page.tsx" with { env: "react-server" };

// One source for both sides: pageProps give the page its searchParams, and the real NuqsAdapter reads
// useSearchParams, which the adapter builds from the url of the same request
const { request, pageProps } = routeRequest("/search", { url: "/search?q=hello&page=2" });

describe("nuqs with the Next.js adapter of nuqs", () => {
  it("starts the server and the client from request.url", async () => {
    await renderServer(<SearchPage {...pageProps} />, {
      request,
      wrapper: NuqsAdapter,
    });
    expect(screen.getByRole("heading", { name: "Server: hello, page 2" })).toBeInTheDocument();
    expect(screen.getByText("Client: hello, page 2")).toBeInTheDocument();
  });

  it("updates nuqs, useSearchParams and the URL with a shallow update, without a navigation", async () => {
    await renderServer(<SearchPage {...pageProps} />, {
      request,
      wrapper: NuqsAdapter,
    });
    await userEvent.click(screen.getByRole("button", { name: "Search react" }));
    expect(await screen.findByText("Client: react, page 2")).toBeInTheDocument();
    expect(screen.getByText("useSearchParams: q=react&page=2")).toBeInTheDocument();
    await waitFor(() => expect(window.location.search).toBe("?q=react&page=2"));
    expect(getNextNavigations()).toEqual([]);
    // Shallow updates do not reach the server, as in Next.js
    expect(screen.getByRole("heading", { name: "Server: hello, page 2" })).toBeInTheDocument();
  });

  it("records shallow: false updates as router navigations; render the new server output with rerender", async () => {
    const view = await renderServer(<SearchPage {...pageProps} />, {
      request,
      wrapper: NuqsAdapter,
    });
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    // nuqs batches URL updates, so the navigation is recorded shortly after the click
    await waitFor(() =>
      expect(getNextNavigations()).toEqual([
        { type: "replace", url: "/search?q=hello&page=3", scroll: false },
      ]),
    );
    // Navigations are recorded, not performed, so the server output stays until the test renders it again
    expect(screen.getByRole("heading", { name: "Server: hello, page 2" })).toBeInTheDocument();
    // As in Next.js, useSearchParams waits with the server output instead of following the URL that nuqs pushed
    expect(screen.getByText("useSearchParams: q=hello&page=2")).toBeInTheDocument();
    const next = request.with({ url: "/search?q=hello&page=3" });
    await view.rerender(<SearchPage {...next.pageProps} />, { request: next });
    expect(screen.getByRole("heading", { name: "Server: hello, page 3" })).toBeInTheDocument();
    expect(await screen.findByText("useSearchParams: q=hello&page=3")).toBeInTheDocument();
  });
});

describe("nuqs with NuqsTestingAdapter", () => {
  it("reads its own searchParams rather than request.url, so pass the same query to both", async () => {
    const updates: UrlUpdateEvent[] = [];
    await renderServer(<SearchPage {...pageProps} />, {
      request,
      wrapper: ({ children }) => (
        <NuqsTestingAdapter
          searchParams="?q=hello&page=2"
          hasMemory
          onUrlUpdate={(update) => updates.push(update)}
        >
          {children}
        </NuqsTestingAdapter>
      ),
    });
    await userEvent.click(screen.getByRole("button", { name: "Search react" }));
    expect(await screen.findByText("Client: react, page 2")).toBeInTheDocument();
    expect(updates.map((update) => update.queryString)).toEqual(["?q=react&page=2"]);
    // NuqsTestingAdapter keeps the update to itself: Next's useSearchParams still reads request.url
    expect(screen.getByText("useSearchParams: q=hello&page=2")).toBeInTheDocument();
  });
});
