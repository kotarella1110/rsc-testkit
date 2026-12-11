import type { Plugin } from "vite";
import type { RscAdapter } from "@rsc-testkit/react/adapter";
import "./augment.ts";
import { provideNextConfig } from "./config.ts";
import { FS_NAME, modulePath } from "./constants.ts";
import { appRouterAliases, ESM_COPY_TO_CJS } from "./internals/main/appRouterAliases.ts";
import { sharedAsyncStorageInstanceModule } from "./internals/main/asyncStorageInstances.ts";
import { useCacheOnServer } from "./useCachePlugin.ts";

// plugin-rsc only keeps next non-external when next is a dependency in the package.json of cwd. Always keep it non-external so both cases behave the same.
// Externalized, the Next.js server code would load the non react-server React, and "use client" Next.js components (next/link and others) would not become Client Component references
const transformNextOnServer: Plugin = {
  name: `${FS_NAME}:server`,
  configEnvironment(name) {
    if (name === "rsc")
      return {
        resolve: { noExternal: ["next"] },
        optimizeDeps: { exclude: ["next"] },
      };
  },
};

// Next.js reads its request stores from these modules. Both copies of next have to use the same stores
const shareAsyncStorageOnServer: Plugin = {
  name: `${FS_NAME}:async-storage`,
  enforce: "pre",
  load(id) {
    return sharedAsyncStorageInstanceModule(id);
  },
};

// resolve.alias is passed on to the rsc-side server, so use a resolve hook that only applies to the test side
const appRouterOnClient: Plugin = {
  name: `${FS_NAME}:app-router`,
  resolveId: {
    order: "pre",
    handler(source) {
      const aliases: Record<string, string> = appRouterAliases("client");
      if (Object.hasOwn(aliases, source)) return aliases[source];
      if (ESM_COPY_TO_CJS.find.test(source))
        return source.replace(ESM_COPY_TO_CJS.find, ESM_COPY_TO_CJS.replacement);
    },
  },
};

export interface NextAdapterOptions {
  // Directory to look for next.config in. Defaults to the Vite root
  dir?: string;
}

export function nextAdapter(options: NextAdapterOptions = {}): RscAdapter {
  return {
    name: "next",
    server: {
      plugins: () => [transformNextOnServer, shareAsyncStorageOnServer, ...useCacheOnServer()],
      setup: modulePath("server"),
      // Next.js skips the unused modules of barrels free of side effects; rscTestkit({ server: { lazyBarrel: false } }) still wins
      lazyBarrel: true,
      modules: {
        ...appRouterAliases("server"),
        "next/cache": modulePath("cache"),
      },
    },
    client: {
      plugins: () => [provideNextConfig(options.dir), appRouterOnClient],
      setup: modulePath("clientSetup"),
    },
  };
}
