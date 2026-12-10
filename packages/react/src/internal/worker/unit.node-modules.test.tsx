import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer, rsc } from "@rsc-testkit/react";
import { ConsumerPage } from "./__fixtures__/ConsumerPage.tsx" with { env: "react-server" };

test("re-evaluates modules in node_modules when a mock is added later", async () => {
  await renderServer(<ConsumerPage />);
  expect(screen.getByText("consumer: used")).toBeInTheDocument();
  rsc.resetModules();
  rsc.mock("fake-ui", () => ({ Used: "mocked" }));
  await renderServer(<ConsumerPage />);
  expect(screen.getByText("consumer: mocked")).toBeInTheDocument();
});
