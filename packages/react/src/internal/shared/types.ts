import type { ReactNode } from "react";
import type { Alias, PluginOption } from "vite";

export interface RscAdapter {
  name: string;
  server?: {
    plugins?: () => PluginOption[];
    // Absolute path of a module exporting a ServerSetupModule
    setup?: string;
    // Specifiers replaced on the server side, with absolute paths
    modules?: Record<string, string>;
    // Default of server.lazyBarrel, used unless the user sets it
    lazyBarrel?: boolean;
  };
  client?: {
    plugins?: () => PluginOption[];
    // Absolute path of a module exporting a ClientSetupModule
    setup?: string;
  };
}

export interface RscTestkitOptions {
  adapters?: RscAdapter[];
  transformCache?: boolean;
  server?: {
    setupFiles?: string[];
    isolation?: "file" | "test";
    /**
     * Returns the plugins added to the rsc-side Vite server. An array is not accepted:
     * the rsc-side server is created per project and recreated on config changes, so reusing plugin instances
     * would leave stateful plugins with the state of the previous server.
     */
    plugins?: () => PluginOption[];
    resolve?: {
      alias?: Alias[] | Record<string, string>;
      conditions?: string[];
      dedupe?: string[];
      external?: string[];
    };
    define?: Record<string, unknown>;
    /**
     * Lazy barrel: the modules that a barrel file declared free of side effects by the "sideEffects" field of package.json
     * re-exports, but that the import does not use, are not loaded or evaluated on the server side, as in Next.js.
     * Defaults to true when an adapter turns it on, false otherwise.
     */
    lazyBarrel?: boolean;
  };
}

export type RscPhase = "render" | "action";

export interface RscCall {
  phase: RscPhase;
  // The same object for the render and every Server Action call of one renderServer() call, to key a WeakMap with
  renderKey: object;
}

export type RenderAfterAction = <T>(render: () => T) => T;

export interface ServerSetupModule {
  wrapRequest?: <T>(request: unknown, next: () => Promise<T>, call: RscCall) => Promise<T>;
  onError?: (error: unknown) => string | undefined;
  // Return false to skip re-rendering after the Server Action. Called inside wrapRequest
  prepareRenderAfterAction?: (
    result: ActionResult,
    call: RscCall,
  ) => Promise<RenderAfterAction | false> | RenderAfterAction | false;
}

export interface ServerHooks {
  wrapRequest: NonNullable<ServerSetupModule["wrapRequest"]>[];
  onError: NonNullable<ServerSetupModule["onError"]>[];
  prepareRenderAfterAction: NonNullable<ServerSetupModule["prepareRenderAfterAction"]>[];
}

export interface ActionResult {
  returnValue?: unknown;
  error?: unknown;
}

export interface RenderControls {
  refresh: () => Promise<void>;
}

export interface ClientSetupModule {
  wrapUI?: (ui: ReactNode, request: unknown, controls: RenderControls) => ReactNode;
  mapError?: (error: unknown, phase: RscPhase) => unknown;
  // Throws when the props of the element given to renderServer() or rerender() do not fit the request
  checkRootProps?: (props: object, request: unknown) => void;
}

// Copied from the resolved config in the main process to configure the rsc-side Vite server
export interface RscServerBase {
  root: string;
  mode: string;
  cacheDir: string;
  envDir: string | false;
  envPrefix: string | string[] | undefined;
  alias: Alias[];
  define: Record<string, unknown>;
  jsx: Record<string, unknown> | undefined;
}

export interface ProvidedState {
  root: string;
  socketPath: string;
  serverSetupFiles: string[];
  serverSetups: string[];
  serverModules: Record<string, string>;
  clientSetups: string[];
  serverIsolation: "file" | "test";
  workerIsolated: boolean;
}
