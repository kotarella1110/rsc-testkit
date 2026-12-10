import type { ReactNode } from "react";
import type { ClientSetupModule, RscPhase, RenderControls } from "../shared/types.ts";
import { getProvided } from "./state.ts";

export type ClientHooks = {
  wrapUI(ui: ReactNode, request: unknown, controls: RenderControls): ReactNode;
  mapError(error: unknown, phase: RscPhase): unknown;
  checkRootProps(props: object, request: unknown): void;
};

// With isolate: false the setup files are re-evaluated per file, so they are imported every time (served from the module cache after the first)
export async function loadClientHooks(): Promise<ClientHooks> {
  const setups = await Promise.all(
    getProvided().clientSetups.map(
      (file) => import(/* @vite-ignore */ file) as Promise<ClientSetupModule>,
    ),
  );
  return {
    wrapUI: (ui, request, controls) =>
      setups.reduce(
        (current, setup) => (setup.wrapUI ? setup.wrapUI(current, request, controls) : current),
        ui,
      ),
    checkRootProps: (props, request) => {
      for (const setup of setups) setup.checkRootProps?.(props, request);
    },
    mapError: (error, phase) =>
      setups.reduce(
        (current, setup) => (setup.mapError ? setup.mapError(current, phase) : current),
        error,
      ),
  };
}
