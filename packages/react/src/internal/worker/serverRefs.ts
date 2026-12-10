import type { ReactElement } from "react";
import { PACKAGE_NAME, SERVER_REF } from "../shared/constants.ts";

export type ServerRef = {
  specifier: string;
  importer: string | undefined;
  name: string;
};

// Stands in for an import with { env: "react-server" }: each export becomes a marked function that points at the server module
export function createServerRefs(specifier: string, importer?: string) {
  const refs: Record<string, unknown> = {};
  return new Proxy(refs, {
    get(target, name) {
      if (typeof name !== "string" || name === "then") return undefined;
      target[name] ??= Object.assign(
        () => {
          throw new Error(
            `[${PACKAGE_NAME}] ${name} is a Server Component and cannot be called in the test. Pass it to renderServer().`,
          );
        },
        { [SERVER_REF]: { specifier, importer, name } satisfies ServerRef },
      );
      return target[name];
    },
  });
}

export function serverRefOf(value: unknown): ServerRef | undefined {
  if (typeof value !== "function") return undefined;
  return (value as { [SERVER_REF]?: ServerRef })[SERVER_REF];
}

export function getServerRef(ui: ReactElement): ServerRef {
  const ref = (ui.type as { [SERVER_REF]?: ServerRef })[SERVER_REF];
  if (!ref) {
    throw new Error(
      `[${PACKAGE_NAME}] renderServer() received an element that was not imported on the server. Import the component with { env: "react-server" }.`,
    );
  }
  return ref;
}
