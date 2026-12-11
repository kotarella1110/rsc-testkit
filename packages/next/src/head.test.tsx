import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { HeadPage } from "./__tests__/fixtures/HeadPage.tsx" with { env: "react-server" };

test("next/head renders nothing in a Server Component and in a Client Component, as in the App Router", async () => {
  await renderServer(<HeadPage />);
  expect(screen.getByText("server body")).toBeInTheDocument();
  expect(screen.getByText("client body")).toBeInTheDocument();
  expect(document.title).toBe("");
  expect(document.querySelector("title")).toBeNull();
});
