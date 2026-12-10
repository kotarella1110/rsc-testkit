import { getRequestContext } from "@rsc-testkit/react/server";

declare module "@rsc-testkit/react" {
  interface RequestContext {
    locale?: string;
  }
}

// Frameworks build their request APIs (cookies(), headers()) on top of this; app code rarely reads it directly
export function Greeting() {
  const locale = getRequestContext()?.locale ?? "en";
  return <p>{locale === "ja" ? "Konnichiwa" : "Hello"}</p>;
}
