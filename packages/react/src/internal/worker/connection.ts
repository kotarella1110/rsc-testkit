import net from "node:net";
import { PACKAGE_NAME } from "../shared/constants.ts";
import {
  onMessages,
  reviveError,
  send,
  type RelayMethod,
  type RelayMethods,
  type Response,
} from "../shared/protocol.ts";

export type RelayConnection = {
  request<K extends RelayMethod>(
    method: K,
    ...params: Parameters<RelayMethods[K]>
  ): Promise<ReturnType<RelayMethods[K]>>;
  close(): void;
};

type Pending = {
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
};

export async function connectToRelay(socketPath: string): Promise<RelayConnection> {
  const socket = net.connect(socketPath);
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("error", reject);
  });
  const pending = new Map<number, Pending>();
  let nextId = 0;
  // The socket must not keep the worker alive while no response is pending
  socket.unref();

  onMessages<Response>(socket, (response) => {
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);
    if (pending.size === 0) socket.unref();
    if (response.error) request.reject(reviveError(response.error));
    else request.resolve(response.result);
  });
  const failAll = (error: unknown) => {
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  };
  socket.on("error", failAll);
  socket.on("close", () =>
    failAll(
      new Error(
        `[${PACKAGE_NAME}] The connection to the rsc server was closed. Check the Vitest output for an error in the main process.`,
      ),
    ),
  );

  return {
    request(method, ...params) {
      return new Promise((resolve, reject) => {
        const id = nextId++;
        pending.set(id, { resolve: resolve as Pending["resolve"], reject });
        socket.ref();
        send(socket, { id, method, params });
      });
    },
    close() {
      socket.end();
    },
  };
}
