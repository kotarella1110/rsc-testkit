import type { Socket } from "node:net";
import type { FetchFunctionOptions, FetchResult } from "vite/module-runner";

export type Invalidations = { version: number; all: boolean; ids: string[] };

export type SerializedBuiltin =
  | { type: "string"; value: string }
  | { type: "RegExp"; source: string; flags: string };

// Lists the imports of the transform result so the worker can request them without waiting for evaluation
export type RelayFetchResult = FetchResult & { imports?: string[] };

// Sent as JSON, so omitted arguments are null
export type RelayMethods = {
  fetchModule(
    url: string,
    importer: string | null,
    options: FetchFunctionOptions,
  ): RelayFetchResult;
  resolveId(source: string, importer: string | null): string | null;
  getBuiltins(): SerializedBuiltin[];
  // Responds without waiting for the prefetch to finish
  warmup(): null;
  prefetch(source: string, importer: string | null): null;
  getInvalidations(since: number): Invalidations;
  reportDependencies(testFile: string, files: string[]): null;
};
export type RelayMethod = keyof RelayMethods;

export type Request = { id: number; method: RelayMethod; params: unknown[] };
export type Response = {
  id: number;
  result?: unknown;
  error?: SerializedError;
};
export type SerializedError = { message: string; [key: string]: unknown };

export function serializeError(error: unknown): SerializedError {
  if (!(error instanceof Error)) return { message: String(error) };
  // Vite transform errors carry id, frame, loc and more as own properties
  return {
    ...(error as unknown as Record<string, unknown>),
    name: error.name,
    message: error.message,
    stack: error.stack,
  };
}

export function reviveError(serialized: SerializedError) {
  return Object.assign(new Error(serialized.message), serialized);
}

// JSON.stringify escapes newlines inside strings, so each line is one message
export function send(socket: Socket, message: Request | Response) {
  socket.write(`${JSON.stringify(message)}\n`);
}

// oxlint-disable-next-line typescript/no-unnecessary-type-parameters -- The type parameter names the type the caller expects from untyped data
export function onMessages<T>(socket: Socket, handle: (message: T) => void) {
  let rest = "";
  socket.setEncoding("utf8");
  // Trimming the buffer on every chunk would copy large responses over and over
  socket.on("data", (chunk: string) => {
    let start = 0;
    let index: number;
    while ((index = chunk.indexOf("\n", start)) !== -1) {
      const line = rest + chunk.slice(start, index);
      rest = "";
      start = index + 1;
      if (line) handle(JSON.parse(line) as T);
    }
    rest += chunk.slice(start);
  });
}
