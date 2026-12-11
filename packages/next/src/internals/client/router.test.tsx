import fs from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, test, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { usePathname, useRouter, useSelectedLayoutSegments } from "next/navigation";
import { useOffline } from "next/offline";
import { dispatchOfflineChange } from "next/dist/client/components/use-offline";
import { getClientInternals, NextRouterProvider, type RouterEvent } from "./router.ts";
import { parseRoute } from "../../route.ts";

function Hooks() {
  useRouter();
  return (
    <p>
      {usePathname()} {JSON.stringify(useSelectedLayoutSegments())}
    </p>
  );
}

function OfflineStatus() {
  return <p>offline: {String(useOffline())}</p>;
}

function renderRouter() {
  const onRouterEvent = vi.fn<(event: RouterEvent) => void>();
  render(
    <NextRouterProvider route={parseRoute({})} onRouterEvent={onRouterEvent} images={undefined}>
      <Hooks />
    </NextRouterProvider>,
  );
  const router = getClientInternals().publicAppRouterInstance as {
    push(href: string, options?: { scroll?: boolean }): void;
    replace(href: string, options?: { scroll?: boolean }): void;
    refresh(): void;
  };
  return { router, onRouterEvent };
}

// Fails when an upgrade of Next.js changes the internals the adapter relies on in the test side
describe("Next.js client internals", () => {
  test("useOffline reads Next's OfflineProvider, which the provider adds with experimental.useOffline", () => {
    render(
      <NextRouterProvider route={parseRoute({})} onRouterEvent={() => {}} images={undefined}>
        <OfflineStatus />
      </NextRouterProvider>,
    );
    expect(screen.getByText("offline: false")).toBeInTheDocument();
    act(() => dispatchOfflineChange(true));
    expect(screen.getByText("offline: true")).toBeInTheDocument();
    act(() => dispatchOfflineChange(false));
  });

  test("the Provider Contexts are the same instances the next/navigation hooks read", () => {
    render(
      <NextRouterProvider route={parseRoute({})} onRouterEvent={() => {}} images={undefined}>
        <Hooks />
      </NextRouterProvider>,
    );
    expect(screen.getByText("/ []")).toBeInTheDocument();
  });

  test("useRouter reads bfcacheId from one of the places the provider fills", () => {
    const navigation = fs.readFileSync(
      createRequire(import.meta.url).resolve("next/dist/client/components/navigation.js"),
      "utf8",
    );
    expect(navigation).toMatch(/layout\?\.(parentRenderTree\.data|parentCacheNode)\.bfcacheId/);
  });

  describe("the router actions the provider reports", () => {
    test("push reports a navigation of type push that scrolls", () => {
      const { router, onRouterEvent } = renderRouter();
      act(() => router.push("/items"));
      expect(onRouterEvent).toHaveBeenCalledExactlyOnceWith({
        kind: "navigate",
        url: new URL("/items", window.location.href),
        type: "push",
        scroll: true,
      });
    });

    test("replace with scroll: false reports a navigation of type replace that does not scroll", () => {
      const { router, onRouterEvent } = renderRouter();
      act(() => router.replace("/items?page=2", { scroll: false }));
      expect(onRouterEvent).toHaveBeenCalledExactlyOnceWith({
        kind: "navigate",
        url: new URL("/items?page=2", window.location.href),
        type: "replace",
        scroll: false,
      });
    });

    test("refresh reports a refresh", () => {
      const { router, onRouterEvent } = renderRouter();
      act(() => router.refresh());
      expect(onRouterEvent).toHaveBeenCalledExactlyOnceWith({ kind: "refresh" });
    });
  });

  test("createMutableActionQueue throws on the second call in a process", () => {
    render(
      <NextRouterProvider route={parseRoute({})} onRouterEvent={() => {}} images={undefined}>
        <Hooks />
      </NextRouterProvider>,
    );
    expect(() => getClientInternals().createMutableActionQueue({})).toThrow(
      /createMutableActionQueue was called more than once/,
    );
  });
});
