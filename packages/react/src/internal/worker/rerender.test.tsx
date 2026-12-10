import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { Counted } from "../../__tests__/fixtures/Counted.tsx" with { env: "react-server" };
import { Greeting } from "../../__tests__/fixtures/Greeting.tsx" with { env: "react-server" };

test("rerender renders again on the server with new props", async () => {
  const view = await renderServer(<Greeting name="first" />);
  expect(screen.getByText("first: set by setupFiles")).toBeInTheDocument();
  await view.rerender(<Greeting name="second" />);
  expect(screen.getByText("second: set by setupFiles")).toBeInTheDocument();
});

test("refresh renders again on the server with the same props", async () => {
  const view = await renderServer(<Counted label="count" />);
  const first = Number(screen.getByText(/^count:/).textContent?.split(": ")[1]);
  await view.refresh();
  expect(screen.getByText(`count: ${first + 1}`)).toBeInTheDocument();
});

test("rerender switches to another Server Component", async () => {
  const view = await renderServer(<Greeting name="before" />);
  await view.rerender(<Counted label="after" />);
  expect(screen.getByText(/^after: \d+$/)).toBeInTheDocument();
  expect(screen.queryByText(/^before:/)).not.toBeInTheDocument();
});
