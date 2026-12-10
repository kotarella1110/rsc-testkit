/* oxlint-disable no-underscore-dangle -- This file installs the webpack and Vite globals that react-server-dom reads */
import { createRequire } from "node:module";

const g = globalThis as Record<string, unknown>;
// The bundled react-server-dom (webpack build) is loaded through Node's require, so the transform cannot rewrite __webpack_require__
g.__webpack_require__ ??= Object.assign(
  (id: string) => (g.__vite_rsc_require__ as (id: string) => unknown)(id),
  { u: () => "" },
);
g.__webpack_chunk_load__ ??= async () => {};
// Vite itself assumes it runs inside webpack when __webpack_require__ exists and then uses this
g.__non_webpack_require__ ??= createRequire(import.meta.url);
