import { registerHooks } from "node:module";
import { globalKey } from "../../constants.ts";

const g = globalThis as { [key: symbol]: unknown };
const HOOKS_KEY = globalKey("clientResolution");

// The Next.js bundler replaces react-server-dom-webpack used by the Next.js client code with the copy in next/dist/compiled.
// Loaded through Node there is no such replacement, and next/link and the router modules fail to load
export function installNextClientResolution() {
  if (g[HOOKS_KEY]) return;
  g[HOOKS_KEY] = true;
  registerHooks({
    resolve(specifier, context, nextResolve) {
      if (
        specifier.startsWith("react-server-dom-webpack/") &&
        context.parentURL?.includes("/node_modules/next/dist/")
      )
        return nextResolve(`next/dist/compiled/${specifier}`, context);
      return nextResolve(specifier, context);
    },
  });
}
