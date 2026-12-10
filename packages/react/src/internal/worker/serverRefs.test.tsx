import { expect, test } from "vitest";
import { screen } from "@testing-library/react";
import { renderServer } from "@rsc-testkit/react";
import { CallServer } from "../../__tests__/fixtures/CallServer.tsx" with { env: "react-server" };
import { description, generateMetadata } from "../../__tests__/fixtures/metadata.ts" with {
  env: "react-server",
};

test("passes the real server values of functions and values imported with { env: 'react-server' } as props", async () => {
  await renderServer(<CallServer generate={generateMetadata} description={description} id="7" />);
  expect(JSON.parse(screen.getByText(/result/).textContent ?? "")).toEqual({
    result: { title: "item 7", value: 41 },
    description: "server only value",
  });
});
