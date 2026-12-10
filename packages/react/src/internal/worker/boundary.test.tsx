import { expect, test } from "vitest";
import { renderServer } from "@rsc-testkit/react";
import { BadProps } from "../../__tests__/fixtures/BadProps.tsx" with { env: "react-server" };
import { ClientOnlyPage } from "../../__tests__/fixtures/ClientOnlyPage.tsx" with {
  env: "react-server",
};
import { ServerOnlyPage } from "../../__tests__/fixtures/ServerOnlyPage.tsx" with {
  env: "react-server",
};

test("fails when a function is passed to a Client Component prop", async () => {
  await expect(renderServer(<BadProps />)).rejects.toThrow(
    /cannot be passed to Client Component props/,
  );
});

test("fails when a Client Component imports server-only", async () => {
  await expect(renderServer(<ServerOnlyPage />)).rejects.toThrow(/server-only/);
});

test("fails when a Server Component imports client-only", async () => {
  await expect(renderServer(<ClientOnlyPage />)).rejects.toThrow(/client-only/);
});
