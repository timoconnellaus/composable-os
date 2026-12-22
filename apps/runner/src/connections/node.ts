// The connections process as the Node host starts it (stage 73 step 2, ADR 1310 decision 17):
// - the `connections` role runs the process and serves its Unix socket (COS_CONNECTIONS_SOCKET);
//   it alone is given CONNECTIONS_KEY;
// - `web` and `worker` reach it through that socket (`connectionsClient`);
// - `all` (development) runs it inside the one process.
// Each binding is ready at once; a call waits until the process has its key.

import { connectionsProcess } from "./gatekeepers.ts";
import type { ConnectionsProcess } from "./process.ts";
import {
  type ConnectionsBinding,
  connectionsBinding,
  inProcessTransport,
  serveConnections,
  socketTransport,
} from "./transport.ts";

export interface StartedConnections {
  /** The process's own binding, in process (its calls on itself, and `all`'s web and worker). */
  readonly binding: ConnectionsBinding;
  /** Resolves once the process has its key and (with a socket) listens. */
  readonly ready: Promise<void>;
  close(): Promise<void>;
}

/** Starts the connections process for the deployment's `env`, serving `socket` when given. */
export function startConnections(
  env: Env,
  options: { key: string | undefined; socket: string | null },
): StartedConnections {
  let server: { close(): Promise<void> } | null = null;
  const started: Promise<ConnectionsProcess> = connectionsProcess(env, options.key).then(
    async (process) => {
      if (options.socket) server = await serveConnections(process, options.socket);
      return process;
    },
  );
  const binding = connectionsBinding(async (request) => inProcessTransport(await started)(request));
  return {
    binding,
    ready: started.then(() => undefined),
    async close() {
      await started.catch(() => undefined);
      await server?.close();
    },
  };
}

/** The local call to the connections process listening at `socket`. */
export function connectionsClient(socket: string): ConnectionsBinding {
  return connectionsBinding(socketTransport(socket));
}
