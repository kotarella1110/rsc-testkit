import { describe, expect, it } from "vitest";
import { renderServer, screen } from "@rsc-testkit/react";
import { Greeting } from "./__fixtures__/Greeting.tsx" with { env: "react-server" };

describe("the request option", () => {
  it("is readable on the server side through getRequestContext()", async () => {
    await renderServer(<Greeting />, { request: { locale: "ja" } });
    expect(screen.getByText("Konnichiwa")).toBeInTheDocument();
  });

  it("is undefined without the option", async () => {
    await renderServer(<Greeting />);
    expect(screen.getByText("Hello")).toBeInTheDocument();
  });
});
