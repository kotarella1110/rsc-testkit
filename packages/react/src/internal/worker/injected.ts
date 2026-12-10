import { createServerRefs } from "./serverRefs.ts";
import { requestPrefetch, requestWarmup } from "./unit.ts";

// Start the rsc transforms when the test file loads instead of waiting for the first renderServer()
requestWarmup();

// Called from code that the test file transform adds
// oxlint-disable-next-line no-underscore-dangle -- Called from transformed test files; the prefix keeps it apart from user names
export function __rscPrefetch(refs: [specifier: string, importer: string][]) {
  for (const [specifier, importer] of refs) requestPrefetch(specifier, importer);
}

// oxlint-disable-next-line no-underscore-dangle -- Called from transformed test files; the prefix keeps it apart from user names
export const __rscRef = createServerRefs;
