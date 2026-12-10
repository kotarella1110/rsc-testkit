import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { versions } from "../../__tests__/versions.ts";
import { ClientPackagesPage } from "./__fixtures__/ClientPackagesPage.tsx" with {
  env: "react-server",
};

describe(`[@vitejs/plugin-rsc ${versions.pluginRsc}] client references inside packages → unstable/pluginRsc.ts (clientReferenceToSpecifier)`, () => {
  it("loads a package whose entry is a Client Component and one that imports a Client Component", async () => {
    await renderServer(<ClientPackagesPage />);
    await userEvent.click(screen.getByRole("button", { name: "toggle: off" }));
    await userEvent.click(screen.getByRole("button", { name: "count: 0" }));
    expect(screen.getByRole("button", { name: "toggle: on" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "count: 1" })).toBeInTheDocument();
  });
});
