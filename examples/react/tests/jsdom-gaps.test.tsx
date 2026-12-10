// The test side is jsdom, and the toolkit does not fill in browser APIs jsdom lacks (matchMedia, IntersectionObserver).
// Stub them in the test, or test those parts in a real browser with Vitest Browser Mode or E2E tests.
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { ThemePage } from "./__fixtures__/ThemePage.tsx" with { env: "react-server" };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("browser APIs missing from jsdom", () => {
  it("fails a Client Component that calls matchMedia", async () => {
    await expect(renderServer(<ThemePage />)).rejects.toThrow(/matchMedia is not a function/);
  });

  it("works once the test stubs matchMedia", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    await renderServer(<ThemePage />);
    expect(screen.getByText("Theme: dark")).toBeInTheDocument();
  });
});
