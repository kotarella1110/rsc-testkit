import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer, rsc } from "@rsc-testkit/react";
import { NextHttpError, NextRedirectError } from "@rsc-testkit/next";
import { NextPage } from "./__tests__/fixtures/NextPage.tsx" with { env: "react-server" };

test("reads cookies and headers of the request from next/headers", async () => {
  await renderServer(<NextPage id="1" />, {
    request: {
      cookies: { session: "abc", theme: "dark mode" },
      headers: { "user-agent": "vitest" },
    },
  });
  expect(screen.getByText("abc")).toBeInTheDocument();
  expect(screen.getByText("session=abc; theme=dark%20mode")).toBeInTheDocument();
  expect(screen.getByText("vitest")).toBeInTheDocument();
});

test("rerender() with another request reads the cookies of that request", async () => {
  const view = await renderServer(<NextPage id="1" />, {
    request: { cookies: { session: "abc" } },
  });
  await view.rerender(<NextPage id="1" />, { request: { cookies: { session: "xyz" } } });
  expect(screen.getByText("xyz")).toBeInTheDocument();
});

test("cookies and headers are empty without a request", async () => {
  await renderServer(<NextPage id="1" />);
  expect(screen.getByText("empty")).toBeInTheDocument();
  expect(screen.getAllByText("none")).toHaveLength(2);
});

test("checks notFound() with toBeNotFound", async () => {
  const rendering = renderServer(<NextPage id="missing" />);
  await expect(rendering).rejects.toBeNotFound();
  await expect(rendering).rejects.toBeInstanceOf(NextHttpError);
  await expect(rendering).rejects.toMatchObject({ status: 404, message: "notFound() was called" });
  await expect(rendering).rejects.not.toBeInstanceOf(NextRedirectError);
});

test("checks redirect() with toRedirectTo, including URLs with ;", async () => {
  const rendering = renderServer(<NextPage id="moved" />);
  await expect(rendering).rejects.toRedirectTo("/items/new;id");
  await expect(rendering).rejects.toRedirectTo("/items/new;id", { type: "replace", status: 307 });
  await expect(rendering).rejects.not.toRedirectTo("/items/new;id", { type: "push" });
  await expect(rendering).rejects.not.toRedirectTo("/items/new;id", { status: 308 });
  await expect(rendering).rejects.toRedirectTo(expect.stringMatching(/^\/items\//));
  await expect(rendering).rejects.not.toRedirectTo("/items/other");
  await expect(rendering).rejects.not.toBeNotFound();
});

test("rsc.mock replaces next/headers including the adapter's implementation", async () => {
  rsc.resetModules();
  rsc.mock("next/headers", () => ({
    cookies: async () => ({
      get: () => ({ value: "mocked" }),
      toString: () => "mocked=1",
    }),
    headers: async () => new Headers(),
  }));
  await renderServer(<NextPage id="1" />);
  expect(screen.getByText("mocked")).toBeInTheDocument();
});

test("exposes the error classes for instanceof only", () => {
  // @ts-expect-error -- The errors are created from Next's digest, so there is no public constructor
  expect(() => new NextHttpError(404, "")).toThrow(TypeError);
  // @ts-expect-error -- The same for redirects
  expect(() => new NextRedirectError("/", "push", 307, "")).toThrow(TypeError);
});
