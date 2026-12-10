// A Server Component imported with { env: "react-server" } is only a reference on the test side:
// the real module runs on the server side. Pass it to renderServer() instead of calling it.
import { describe, expect, it } from "vitest";
import { ProfileCard } from "../src/app/ProfileCard.tsx" with { env: "react-server" };

describe("calling a Server Component directly", () => {
  it("throws and points at renderServer()", () => {
    expect(() => ProfileCard({ name: "Ada", visits: 0 })).toThrow(/Pass it to renderServer\(\)/);
  });
});
