import { createHash } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { PACKAGE_NAME, PLUGIN_NAME } from "../shared/constants.ts";
import {
  onMessages,
  send,
  serializeError,
  type RelayMethod,
  type RelayMethods,
  type Request,
} from "../shared/protocol.ts";
import { RscModules, type RscModulesConfig } from "./rscModules.ts";

// Unix socket paths are limited to 104 bytes on macOS, which a deep tmpDir can exceed
const MAX_SOCKET_PATH = 100;

export function socketPathFor(tmpDir: string, key: string) {
  if (process.platform === "win32") return `\\\\.\\pipe\\${PLUGIN_NAME}-${process.pid}-${key}`;
  const inTmpDir = path.join(tmpDir, `${PLUGIN_NAME}.sock`);
  if (Buffer.byteLength(inTmpDir) <= MAX_SOCKET_PATH) return inTmpDir;
  const hash = createHash("sha256").update(inTmpDir).digest("hex").slice(0, 12);
  return path.join(os.tmpdir(), `${PLUGIN_NAME}-${process.pid}-${hash}.sock`);
}

export type RelayConfig = RscModulesConfig & { socketPath: string };

type Handlers = {
  [K in RelayMethod]: (
    ...params: Parameters<RelayMethods[K]>
  ) => ReturnType<RelayMethods[K]> | Promise<ReturnType<RelayMethods[K]>>;
};

// One rsc server per main process, shared by all test workers through a socket
export class RscRelay {
  readonly socketPath: string;
  private modules: Promise<RscModules> | undefined;
  private started: RscModules | undefined;
  private listener: net.Server | undefined;
  private readonly sockets = new Set<net.Socket>();
  private readonly dependencies = new Map<string, Set<string>>();
  private closed = false;

  private readonly handlers: Handlers = {
    fetchModule: async (...params) => (await this.getModules()).fetchModule(...params),
    resolveId: async (...params) => (await this.getModules()).resolveId(...params),
    getBuiltins: async () => (await this.getModules()).getBuiltins(),
    warmup: async () => {
      (await this.getModules()).warmup();
      return null;
    },
    prefetch: async (...params) => {
      (await this.getModules()).prefetch(...params);
      return null;
    },
    getInvalidations: async (since) => (await this.getModules()).getInvalidations(since),
    reportDependencies: (testFile, files) => {
      this.dependencies.set(testFile, new Set(files));
      return null;
    },
  };

  constructor(private readonly config: RelayConfig) {
    this.socketPath = config.socketPath;
  }

  async listen() {
    if (process.platform !== "win32") {
      fs.mkdirSync(path.dirname(this.socketPath), { recursive: true });
      fs.rmSync(this.socketPath, { force: true });
    }
    const listener = net.createServer((socket) => this.accept(socket));
    this.listener = listener;
    await new Promise<void>((resolve, reject) => {
      listener.once("error", reject);
      listener.listen(this.socketPath, () => resolve());
    });
    // Listening alone must not keep Vitest from exiting
    listener.unref();
  }

  // Created lazily so runs without any server component do not pay for starting Vite
  private getModules() {
    if (this.closed)
      return Promise.reject(
        new Error(
          `[${PACKAGE_NAME}] The rsc server is already closed. Restart Vitest if this happens outside of shutdown.`,
        ),
      );
    this.modules ??= RscModules.create(this.config).then((modules) => (this.started = modules));
    return this.modules;
  }

  private accept(socket: net.Socket) {
    this.sockets.add(socket);
    socket.on("close", () => this.sockets.delete(socket));
    socket.on("error", () => socket.destroy());
    onMessages<Request>(socket, async (request) => {
      try {
        const result = await this.handle(request);
        send(socket, { id: request.id, result });
      } catch (error) {
        send(socket, { id: request.id, error: serializeError(error) });
      }
    });
  }

  private handle({ method, params }: Request) {
    if (!Object.hasOwn(this.handlers, method))
      throw new Error(`[${PACKAGE_NAME}] unknown method: ${method}`);
    const handler = this.handlers[method] as (...params: unknown[]) => unknown;
    return handler(...params);
  }

  async serverReferenceKey(file: string) {
    return (await this.getModules()).serverReferenceKey(file);
  }

  async invalidate(file: string) {
    (await this.modules)?.invalidateFile(file);
  }

  testFilesUsing(file: string) {
    const used = [file, ...(this.started?.filesReading(file) ?? [])];
    return [...this.dependencies].flatMap(([testFile, files]) =>
      used.some((candidate) => files.has(candidate)) ? [testFile] : [],
    );
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    for (const socket of this.sockets) socket.destroy();
    await new Promise<void>((resolve) =>
      this.listener ? this.listener.close(() => resolve()) : resolve(),
    );
    if (process.platform !== "win32") fs.rmSync(this.socketPath, { force: true });
    await this.modules?.then(
      (modules) => modules.close(),
      () => {},
    );
  }
}
