import path from "node:path";

export const PACKAGE_NAME = "@rsc-testkit/react";
// Used in plugin names, file names, pipe names and cache directories, so it must not contain "/"
export const PLUGIN_NAME = "rsc-testkit";
export const PROVIDE_KEY = "rscTestkit";
// src/ when running from source, dist/ when installed
export const SRC_DIR = path.resolve(import.meta.dirname, "../..");
const MODULE_EXTENSION = path.extname(import.meta.filename);

// Files loaded by absolute path at runtime use the extension of the running build (.ts from source, .js from dist)
export function modulePath(file: string) {
  return path.join(SRC_DIR, `${file}${MODULE_EXTENSION}`);
}

export const RSC_ENTRY = modulePath("internal/rsc/entry");
export const CLIENT_SETUP = modulePath("internal/worker/setup");
export const INJECTED = modulePath("internal/worker/injected");

export function globalKey(name: string) {
  return Symbol.for(`${PACKAGE_NAME}.${name}`);
}

// Spelled out instead of globalKey() so TypeScript keeps them as unique symbols for typed property keys
export const SERVER_REF = Symbol.for(`${PACKAGE_NAME}.serverRef`);
export const GLOBAL_STATE = Symbol.for(`${PACKAGE_NAME}.state`);
export const MOCK_QUERY = `${PLUGIN_NAME}-mock`;
export const ACTUAL_PREFIX = `${PLUGIN_NAME}-actual:`;
