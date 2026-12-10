import { expect, test } from "vitest";
import * as testingLibrary from "@testing-library/react";
import { renderServer, screen, within } from "@rsc-testkit/react";
import { Greeting } from "./__tests__/fixtures/Greeting.tsx" with { env: "react-server" };

test("re-exports screen and within from React Testing Library", async () => {
  expect(screen).toBe(testingLibrary.screen);
  const { container } = await renderServer(<Greeting name="Ada" />);
  expect(within(container).getByText(/^Ada:/)).toBeInTheDocument();
});
