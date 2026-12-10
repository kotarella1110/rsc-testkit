import path from "node:path";

export const PACKAGE_NAME = "@rsc-testkit/next";
// Used in plugin names, temporary directories and the build id, so it must not contain "/"
export const FS_NAME = "rsc-testkit-next";

export function globalKey(name: string) {
  return Symbol.for(`${PACKAGE_NAME}.${name}`);
}

const MODULE_EXTENSION = path.extname(import.meta.filename);

// Files loaded by absolute path at runtime use the extension of the running build (.ts from source, .js from dist)
export function modulePath(file: string) {
  return path.join(import.meta.dirname, `${file}${MODULE_EXTENSION}`);
}
