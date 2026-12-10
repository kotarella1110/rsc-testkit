import { createRequire } from "node:module";
import { PACKAGE_NAME } from "../shared/constants.ts";
import { packageVersion } from "../shared/packageVersion.ts";

// Thrown where an unexported convention of an upstream package turns out different, so the message points at the file to review
export function upstreamMismatch(dependency: string, file: string, detail: string) {
  const version = packageVersion(createRequire(import.meta.url), dependency) ?? "unknown";
  return new Error(
    `[${PACKAGE_NAME}] ${dependency}@${version} no longer matches ${detail}. Review src/internal/unstable/${file}.`,
  );
}
