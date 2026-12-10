import type { ReactNode } from "react";
import type { RscPhase, RenderControls } from "@rsc-testkit/react/adapter";

export class ExposedError extends Error {
  constructor(
    readonly code: string,
    readonly phase: RscPhase,
  ) {
    super(`exposed ${code} (${phase})`);
  }
}

export function wrapUI(ui: ReactNode, request: unknown, controls: RenderControls) {
  const { wrapped, theme } = (request ?? {}) as { wrapped?: boolean; theme?: string };
  if (!wrapped) return ui;
  return (
    <section aria-label="wrapped">
      {theme && <p>wrapped for {theme}</p>}
      {ui}
      <button onClick={() => void controls.refresh()}>adapter refresh</button>
    </section>
  );
}

export function mapError(error: unknown, phase: RscPhase) {
  const digest = (error as { digest?: unknown } | undefined)?.digest;
  if (typeof digest === "string" && digest.startsWith("exposed:"))
    return new ExposedError(digest.slice(8), phase);
  return error;
}

// Lets tests check that renderServer() and rerender() pass the root props and the request
export function checkRootProps(props: object, request: unknown) {
  const { checked } = props as { checked?: string };
  if (checked !== undefined && (request as { theme?: string } | undefined)?.theme !== checked)
    throw new Error(`checked "${checked}" does not fit the request`);
}
