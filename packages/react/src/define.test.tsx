import { expect, test } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { DefinePage } from "./__tests__/fixtures/DefinePage.tsx" with { env: "react-server" };

test("passes define of the config to both sides, and server.define overrides it on the server side only", async () => {
  await renderServer(<DefinePage />);
  expect(screen.getByText("server both: config")).toBeInTheDocument();
  expect(screen.getByText("client both: config")).toBeInTheDocument();
  expect(screen.getByText("server side: server")).toBeInTheDocument();
  expect(screen.getByText("client side: config")).toBeInTheDocument();
});

test("reads test.env on the server side, which runs in the same process", async () => {
  await renderServer(<DefinePage />);
  expect(screen.getByText("server env: from test.env")).toBeInTheDocument();
});
