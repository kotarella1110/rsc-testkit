import { expect, test } from "vitest";
import { renderServer } from "@rsc-testkit/react";
import { BarrelPage } from "./__tests__/fixtures/BarrelPage.tsx" with { env: "react-server" };

test("server.lazyBarrel: false of rscTestkit() turns off the adapter's default", async () => {
  await expect(renderServer(<BarrelPage />)).rejects.toThrow("createContext is not a function");
});
