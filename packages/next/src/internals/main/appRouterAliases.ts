import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// In App Router code the Next.js bundler replaces entries such as next/link with App Router modules (createAppRouterApiAliases in
// create-compiler-aliases). Without that, the test side loads Pages Router components and the rsc side loads components with hooks.
// "use client" components on the rsc side use the ESM copies: plugin-rsc cannot read CommonJS exports and would create references without exports
export function appRouterAliases(side: "client" | "server"): Record<string, string> {
  if (side === "client")
    return {
      "next/link": require.resolve("next/dist/client/app-dir/link"),
      "next/form": require.resolve("next/dist/client/app-dir/form"),
      "next/dynamic": require.resolve("next/dist/shared/lib/app-dynamic"),
      "next/head": require.resolve("next/dist/client/components/noop-head"),
    };
  return {
    "next/link": require.resolve("next/dist/esm/client/app-dir/link.react-server.js"),
    "next/form": require.resolve("next/dist/esm/client/app-dir/form.js"),
    "next/script": require.resolve("next/dist/esm/client/script.js"),
    "next/image": require.resolve("next/dist/esm/shared/lib/image-external.js"),
    "next/dynamic": require.resolve("next/dist/shared/lib/app-dynamic"),
    "next/navigation": require.resolve("next/dist/client/components/navigation.react-server"),
    "next/error": require.resolve("next/dist/api/error.react-server"),
    "next/head": require.resolve("next/dist/client/components/noop-head"),
  };
}

// References created on the rsc side from the ESM copies are loaded from the CommonJS next/dist on the test side.
// The ESM copies create their own Contexts, which would not match the ones next/navigation reads
export const ESM_COPY_TO_CJS = {
  find: /^(.*\/)?next\/dist\/esm\/(.*)$/,
  replacement: "$1next/dist/$2",
};
