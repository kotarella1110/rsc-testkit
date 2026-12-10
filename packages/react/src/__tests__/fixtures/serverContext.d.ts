import "@rsc-testkit/react";

declare module "@rsc-testkit/react" {
  interface RequestContext {
    theme?: string;
    session?: string;
    label?: string;
    wrapped?: boolean;
  }
}
