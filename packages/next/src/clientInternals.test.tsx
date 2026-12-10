import { describe, expect, test, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { usePathname, useRouter, useSelectedLayoutSegments } from "next/navigation";
import { useOffline } from "next/offline";
import { dispatchOfflineChange } from "next/dist/client/components/use-offline";
import { getClientInternals, NextRouterProvider, type RouterAction } from "./clientInternals.ts";
import { parseRoute } from "./route.ts";

// Fails when an upgrade of Next.js changes the internals the adapter relies on in the test side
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

describe("Next.js client internals", () => {
  test("useOffline reads Next's OfflineProvider, which the provider adds with experimental.useOffline", () => {
    render(
      <NextRouterProvider route={parseRoute({})} onAction={() => {}} images={undefined}>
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
      <NextRouterProvider route={parseRoute({})} onAction={() => {}} images={undefined}>
        <Hooks />
      </NextRouterProvider>,
    );
    expect(screen.getByText("/ []")).toBeInTheDocument();
  });

  test("navigator push passes ACTION_NAVIGATE and the URL to the action queue dispatch", () => {
    const onAction = vi.fn<(action: RouterAction) => void>();
    render(
      <NextRouterProvider route={parseRoute({})} onAction={onAction} images={undefined}>
        <Hooks />
      </NextRouterProvider>,
    );
    const router = getClientInternals().publicAppRouterInstance as {
      push(href: string): void;
    };
    act(() => router.push("/items"));
    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        type: getClientInternals().ACTION_NAVIGATE,
        url: new URL("/items", window.location.href),
        navigateType: "push",
      }),
    );
  });

  test("createMutableActionQueue throws on the second call in a process", () => {
    render(
      <NextRouterProvider route={parseRoute({})} onAction={() => {}} images={undefined}>
        <Hooks />
      </NextRouterProvider>,
    );
    expect(() => getClientInternals().createMutableActionQueue({})).toThrow(
      /createMutableActionQueue was called more than once/,
    );
  });
});
