// The Node host (stage 68 step 7, ADR 1310): one image, a role per process. `startNodeHost` is
// what the entry calls once it has read the process environment (node/main.mjs, node/dev.mjs):
//
// - it opens the process's pool (`pooledDatabase`) and binds it where stage 67's code reads the
//   database (HYPERDRIVE), in place of Hyperdrive;
// - it binds the fleet's bucket as BLOBS (S3; the local S3 in development) and the rate limits its
//   role counts, in the process (stage 68 step 9);
// - it binds the Sandbox port as SANDBOX (stage 69): with COS_SANDBOX_FUNCTION_PREFIX, each
//   client's own Lambda function at the version the release published for it, whose runs call back
//   on this process's door (reached on the box's private address); with COS_SANDBOX=local, the same entry in child processes, which settings.ts allows
//   only in development and tests; the connections process runs no code and has neither;
// - beside it, the fleet's checks function as CHECKS (stage 69 step 8), with COS_CHECKS_FUNCTION
//   and the version the release published: a check run reads and answers through the same door;
// - the `worker` role, with a deployed sandbox, serves the boundary check on a socket inside its
//   container (boundary.ts, stage 69 step 7): the probe from inside the functions, the host role's
//   Lambda permissions and the conformance suite, for `cos fleet check`;
// - it builds `Env` from the settings, binds what later steps bring as stand-ins (pending.ts), and
//   constructs the runner's entry in process as RUNNER: `web` and `worker` both hold the runner and
//   call it as a function;
// - it starts the app (`startApp`) and the runner (`startRunner`) with that environment, once;
// - `fetch` serves one request as the Workers' `fetch` entry did, held until it settles;
// - the `worker` role runs the background work (worker.ts, stage 68 step 8): the schedule list,
//   each client's jobs, woken by NOTIFY, a timer and the minute tick;
// - the `web` role holds the live sockets (stage 74, server/live/sockets.ts), bound as
//   LIVE_SOCKETS, told of each write's live topics by its `cos_live` notice; `upgrade` takes a
//   socket's upgrade request through the entries (upgrade.ts);
// - the `web` role holds what makes members' pictures again (stage 150, ADR 2101), a thread of its
//   own started for the first picture and ended when there is nothing left to make;
// - every role binds the assistant's threads and the builder's chats as ASSISTANT and BUILDER
//   (stage 72 step 3: server/assistant/hub.ts, server/build/hub.ts): a turn runs in the web
//   process that took its message, and the worker posts agents' reports and routines' messages
//   and runs compaction's idle wake-ups; the `web` role's thread sockets hear the other
//   processes' turns on `cos_assistant`;
// - the process holds one listening connection (`@composable-os/db/notices`), which the worker's
//   jobs, the web's live sockets and its thread sockets share;
// - `close` stops taking work, waits for what the process holds for up to the grace, and ends the
//   pool.

import { randomBytes } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { awsCredentialProvider } from "@composable-os/aws";
import { LIVE_CHANNEL, setHostAwsCredentials, setPictureMaker } from "@composable-os/core";
import { type Held, processHeld } from "@composable-os/core/held";
import { processRateLimits } from "@composable-os/core/rate-limits";
import { servesManyClients } from "@composable-os/db/client-entries";
import { runnerCallerProps } from "@composable-os/db/client-proofs";
import { scopeEnvironment } from "@composable-os/db/job-scopes";
import { createNotices } from "@composable-os/db/notices";
import { pooledDatabase } from "@composable-os/db/postgres-fleet";
import { s3Bucket } from "@composable-os/db/s3-bucket";
import type { Sandbox } from "@composable-os/db/sandbox";
import { createPictureMaker } from "@composable-os/pictures";
import { conformanceItems } from "@composable-os/runner/conformance";
import Runner, {
  connectionsClient,
  minuteTick,
  type RunnerEntry,
  runnerJobKinds,
  type StartedConnections,
  startConnections,
  startRunner,
} from "@composable-os/runner/runner";
import {
  type ChecksPort,
  checksFunction,
  createDoor,
  functionSandbox,
  type Invoker,
  lambdaChecksInvoker,
  lambdaInvoker,
  localSandbox,
} from "@composable-os/sandbox";
import { startApp } from "../server/app.ts";
import { createAssistantHub, THREAD_CHANNEL } from "../server/assistant/hub.ts";
import { createBuilderHub } from "../server/build/hub.ts";
import { type AppParts, hostFetch } from "../server/entry.ts";
import { createLiveSockets, type LiveSockets } from "../server/live/sockets.ts";
import {
  BOUNDARY_SOCKET,
  type BoundaryReport,
  type BoundaryRequest,
  hostPermissions,
  runBoundaryCheck,
  serveBoundaryCheck,
} from "./boundary.ts";
import { clientClosedResponse, closedByClient } from "./http.ts";
import { pendingBindings } from "./pending.ts";
import { type HostSettings, runsWorker, SHUTDOWN_GRACE_MS, servesHttp } from "./settings.ts";
import { createUpgrader } from "./upgrade.ts";
import { appJobKinds, type BackgroundWorker, startWorker } from "./worker.ts";

export interface NodeHost {
  readonly settings: HostSettings;
  /** The deployment's environment, as the code reads it. */
  readonly env: Env;
  /** What the process holds: requests in flight and the work they started. */
  readonly held: Held;
  /** One request, through the app's entries. Refused once the host is closing. */
  fetch(request: Request): Promise<Response>;
  /** An `Upgrade: websocket` request (a live socket), through the same entries. */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void;
  /** The `worker` role's background work, once it has started (null in a `web` process). */
  readonly worker: Promise<BackgroundWorker> | null;
  /**
   * The `web` role's live sockets (null in a `worker` process), and when they hear notices: once
   * the listening connection listens to `cos_live`.
   */
  readonly live: { sockets: LiveSockets; listening: Promise<void> } | null;
  /** Whether the host is closing: it takes no new work. */
  readonly closing: boolean;
  /**
   * Stops taking work, waits up to `graceMs` for what it holds, and ends the pool. True when all
   * of it finished in time.
   */
  close(graceMs?: number): Promise<boolean>;
}

/** The answer to a request that reaches a host that is shutting down. */
function closingResponse(): Response {
  return new Response("The host is restarting", {
    status: 503,
    headers: { "retry-after": "5", connection: "close" },
  });
}

/** A runtime context for the runner's entry: its held work and, on many clients, its caller. */
function runnerContext(env: Env, held: Held): ExecutionContext {
  const host = env as unknown as Record<string, string | undefined>;
  return {
    waitUntil: (work: Promise<unknown>) => held.waitUntil(work),
    passThroughOnException() {},
    // The app is the runner's only caller (`callAs` checks it): in process, the proof is made
    // here from the host's props key, as the deploy made the service binding's.
    props:
      servesManyClients(env) && host.COS_PROPS_KEY && host.COS_HOST_ENVIRONMENT
        ? runnerCallerProps(host.COS_PROPS_KEY, host.COS_HOST_ENVIRONMENT as never)
        : {},
  } as unknown as ExecutionContext;
}

/**
 * The connections process (stage 73, ADR 1310 decision 17), bound as CONNECTIONS: run here by the
 * `connections` role (serving its socket) and by `all` (inside the one process, with its key, or
 * in development a key of this start's, so what was connected is lost at restart); reached
 * through the socket by `web` and `worker`. Null when this process runs none.
 */
function bindConnections(settings: HostSettings, env: Env): StartedConnections | null {
  const bindings = env as unknown as Record<string, unknown>;
  const { key, socket } = settings.connections;
  if (settings.role === "web" || settings.role === "worker") {
    if (socket) bindings.CONNECTIONS = connectionsClient(socket);
    return null;
  }
  let runKey = key;
  if (!runKey && settings.role === "all" && settings.development) {
    runKey = randomBytes(32).toString("base64");
    console.warn(
      "cos-host: no CONNECTIONS_KEY; the connections process seals with a key of this start's (development)",
    );
  }
  if (!runKey) return null;
  const started = startConnections(env as never, {
    key: runKey,
    socket: settings.role === "connections" ? socket : null,
  });
  started.ready.catch((error: unknown) =>
    console.error("cos-host: the connections process did not start:", error),
  );
  bindings.CONNECTIONS = started.binding;
  return started;
}

/**
 * The process's sandbox (stage 69): null for the connections process, which runs no code, and when
 * COS_SANDBOX is unset. A deployment is a host of many clients: each run is a client's, invoked on
 * that client's own function (`forClient`), and the host has no function of its own.
 */
function startSandbox(settings: HostSettings): {
  sandbox: Sandbox;
  checks: ChecksPort | null;
  /** The boundary check (stage 69 step 7), on a deployment's sandbox only. */
  boundary?: (request: BoundaryRequest) => Promise<BoundaryReport>;
  close(): void;
} | null {
  if (settings.role === "connections") return null;
  if (settings.sandbox === "local") {
    const local = localSandbox({ mode: "development" });
    return { sandbox: local, checks: null, close: () => local.close() };
  }
  const fn = settings.sandboxFunction;
  if (settings.sandbox !== "function" || !fn) return null;
  // The door listens on every address of the container; the function reaches it through the
  // box's private address, where the port is published.
  const door = createDoor({ bind: "0.0.0.0", port: fn.doorPort, advertise: fn.doorAddress });
  door
    .ready()
    .catch((error: unknown) => console.error("cos-host: the sandbox door did not open:", error));
  const credentials = awsCredentialProvider({ env: settings.vars });
  const invokerFor = (client: string): Invoker => {
    // An own property only: a client id may be a name every object has, such as "constructor".
    const version = Object.hasOwn(fn.versions, client) ? fn.versions[client] : undefined;
    if (!version) return noFunction(client);
    return lambdaInvoker({
      region: fn.region,
      functionName: `${fn.functionPrefix}-${client}`,
      qualifier: version,
      credentials,
    });
  };
  const sandbox = functionSandbox({ door, invoker: null, invokerFor });
  // The fleet's checks function: a check run reads its files and posts its answer on this door.
  const checksFn = settings.checksFunction;
  const checksInvoker = checksFn
    ? lambdaChecksInvoker({
        region: fn.region,
        functionName: checksFn.functionName,
        qualifier: checksFn.version,
        credentials,
      })
    : null;
  const checks = checksInvoker ? checksFunction({ door, invoker: checksInvoker }) : null;
  const boundary = (request: BoundaryRequest) =>
    runBoundaryCheck(
      {
        door,
        region: fn.region,
        functionPrefix: fn.functionPrefix,
        versions: fn.versions,
        invokerFor,
        sandboxFor: (client) => sandbox.forClient?.(client) ?? sandbox,
        checks:
          checksFn && checksInvoker
            ? {
                functionName: checksFn.functionName,
                version: checksFn.version,
                invoker: checksInvoker,
              }
            : null,
        permissions: hostPermissions(fn.region, credentials),
        conformance: conformanceItems,
      },
      request,
    );
  return { sandbox, checks, boundary, close: () => void door.close() };
}

/** A client with no sandbox function yet: each run is refused, saying so. */
function noFunction(client: string): Invoker {
  return {
    invoke: async () => {
      throw new Error(
        `The client ${client} has no sandbox function yet, so its code cannot run: \`cos client add\` creates it`,
      );
    },
  };
}

/** Starts the host in this process: the database, the runner, the app and, by role, the crons. */
export function startNodeHost(settings: HostSettings, parts: AppParts): NodeHost {
  const database = pooledDatabase(settings.databaseUrl, { max: settings.poolSize });
  const held = processHeld();
  const limits = processRateLimits({
    processes: [
      ...(servesHttp(settings.role) ? (["web"] as const) : []),
      ...(runsWorker(settings.role) ? (["worker"] as const) : []),
    ],
    maxKeys: settings.rateLimitKeys,
  });
  const sweep = setInterval(() => limits.sweep(), 60_000);
  sweep.unref();
  // The host's AWS credentials (the box's credentials file) for every model call made for a
  // client, whose own environment never carries them.
  if (settings.vars.COS_AWS_CREDENTIALS_FILE?.trim() || settings.vars.AWS_ACCESS_KEY_ID?.trim()) {
    setHostAwsCredentials(awsCredentialProvider({ env: settings.vars }));
  }
  const sandbox = startSandbox(settings);
  // What makes a member's picture again from its pixels: one for the process, for all its clients.
  const pictures =
    settings.pictures && servesHttp(settings.role) ? createPictureMaker(settings.pictures) : null;
  if (pictures) setPictureMaker(pictures);
  // The boundary check (stage 69 step 7): asked of the worker, inside its container only.
  const boundary =
    sandbox?.boundary && runsWorker(settings.role)
      ? serveBoundaryCheck(BOUNDARY_SOCKET, sandbox.boundary)
      : null;
  // The process's one listening connection, opened on first use (by the worker or the sockets).
  const notices = createNotices({
    connectionString: settings.databaseUrl,
    onError: (error) => console.error("cos-host: the listening connection:", error),
  });
  const sockets = servesHttp(settings.role) ? createLiveSockets() : null;
  // A client's environment as it is now, for what outlives its request (ADR 1800).
  const current = (scope: string): Promise<object | null> => scopeEnvironment(env, scope);
  const threads = createAssistantHub({ current });
  const env = {
    ...settings.vars,
    ...pendingBindings(),
    ...limits.bindings,
    ...(settings.bucket ? { BLOBS: s3Bucket(settings.bucket) } : {}),
    ...(sandbox ? { SANDBOX: sandbox.sandbox } : {}),
    ...(sandbox?.checks ? { CHECKS: sandbox.checks } : {}),
    ...(sockets ? { LIVE_SOCKETS: sockets } : {}),
    ASSISTANT: threads,
    BUILDER: createBuilderHub({ current }),
    HYPERDRIVE: database.binding,
  } as unknown as Env;
  const ctx = runnerContext(env, held);
  // One environment for both: the runner's code reads the same settings and bindings.
  startRunner(env as never);
  const connections = bindConnections(settings, env);
  const runnerEntry: RunnerEntry = new Runner(ctx, env as never);
  (env as unknown as { RUNNER: RunnerEntry }).RUNNER = runnerEntry;
  const app = startApp(env);
  const appCtx = {
    waitUntil: (work: Promise<unknown>) => held.waitUntil(work),
    passThroughOnException() {},
    props: {},
  } as unknown as ExecutionContext;

  let closing = false;
  let closed: Promise<boolean> | null = null;
  const worker = runsWorker(settings.role)
    ? app.ready().then(() =>
        startWorker({
          env,
          runner: { runnerJobKinds, minuteTick },
          appJobKinds,
          connectionString: settings.databaseUrl,
          notices,
          hold: (work) => held.hold(work),
        }),
      )
    : null;
  worker?.catch((error: unknown) => console.error("cos-host: the worker did not start:", error));
  // A write's live topics, from any process: told to this process's sockets. While the connection
  // was down notices were lost, so every socket is closed and its app reconnects and reads again.
  let unlisten: (() => Promise<void>) | null = null;
  const listening = sockets
    ? notices
        .listen(LIVE_CHANNEL, (payload) => sockets.notice(payload), {
          catchUp: () => sockets.closeAll(),
        })
        .then((stop) => {
          unlisten = stop;
        })
    : null;
  listening?.catch((error: unknown) =>
    console.error("cos-host: live sockets hear no notices:", error),
  );
  // Turns running in another web process: their events and frames, for this process's windows.
  // While the connection was down some were lost, so every window reconnects and reads again.
  let unlistenThreads: (() => Promise<void>) | null = null;
  const threadsListening = sockets
    ? notices
        .listen(THREAD_CHANNEL, (payload) => threads.notice(payload), {
          catchUp: () => threads.closeAll(),
        })
        .then((stop) => {
          unlistenThreads = stop;
        })
    : null;
  threadsListening?.catch((error: unknown) =>
    console.error("cos-host: the assistant's sockets hear no notices:", error),
  );
  const upgrader = createUpgrader(
    (request) => {
      if (closing) return Promise.resolve(closingResponse());
      return held
        .hold(async () => {
          await app.ready();
          return hostFetch(request, env, appCtx, parts);
        })
        .catch((error: unknown) => {
          // The client went away (a page left, a fetch cancelled): nobody to answer, nothing to
          // log (stage 68 step 12). Any other failure is thrown on to the entry.
          if (closedByClient(request, error)) return clientClosedResponse();
          throw error;
        });
    },
    { callerAddressHeader: settings.callerAddressHeader },
  );

  return {
    settings,
    env,
    held,
    worker,
    live: sockets && listening ? { sockets, listening } : null,
    upgrade: (req, socket, head) => upgrader.upgrade(req, socket, head),
    get closing() {
      return closing;
    },
    fetch(request) {
      if (closing) return Promise.resolve(closingResponse());
      return held
        .hold(async () => {
          await app.ready();
          return hostFetch(request, env, appCtx, parts);
        })
        .catch((error: unknown) => {
          // The client went away (a page left, a fetch cancelled): nobody to answer, nothing to
          // log (stage 68 step 12). Any other failure is thrown on to the entry.
          if (closedByClient(request, error)) return clientClosedResponse();
          throw error;
        });
    },
    close(graceMs = SHUTDOWN_GRACE_MS) {
      closed ??= (async () => {
        closing = true;
        const stopping = worker?.then((started) => started.stop()).catch(() => {});
        clearInterval(sweep);
        // A socket is no work held: each is closed now, and its app reconnects to the next process.
        sockets?.closeAll();
        threads.closeAll();
        upgrader.close();
        await unlisten?.().catch(() => {});
        await unlistenThreads?.().catch(() => {});
        const finished = await held.drain(graceMs);
        await stopping;
        await notices.close().catch(() => {});
        if (pictures) {
          setPictureMaker(null);
          await pictures.close();
        }
        await boundary?.close().catch(() => {});
        sandbox?.close();
        await connections?.close().catch(() => {});
        await database.close().catch(() => {});
        return finished;
      })();
      return closed;
    },
  };
}
