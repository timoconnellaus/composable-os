// The Node host (stage 68 step 7, ADR 1310): one image, a role per process. `startNodeHost` is
// what the entry calls once it has read the process environment (node/main.mjs, node/dev.mjs):
//
// - it opens the process's pool (`pooledDatabase`) and binds it where stage 67's code reads the
//   database (HYPERDRIVE), in place of Hyperdrive;
// - it binds the fleet's bucket as BLOBS (S3; the local S3 in development) and the rate limits its
//   role counts, in the process (stage 68 step 9);
// - it binds the Sandbox port as LOADER: the local sandbox (child processes) with COS_SANDBOX=local,
//   which settings.ts allows only in development and tests (stage 68 step 10); stage 69 brings the
//   deployment's;
// - it builds `Env` from the settings, binds what later steps bring as stand-ins (pending.ts), and
//   constructs the runner's entry in process as RUNNER: `web` and `worker` both hold the runner and
//   call it as a function;
// - it starts the app (`startApp`) and the runner (`startRunner`) with that environment, once;
// - `fetch` serves one request as the Workers' `fetch` entry did, held until it settles;
// - the `worker` role runs the background work (worker.ts, stage 68 step 8): the schedule list,
//   each client's jobs, woken by NOTIFY, a timer and the minute tick;
// - `close` stops taking work, waits for what the process holds for up to the grace, and ends the
//   pool.

import { randomBytes } from "node:crypto";
import { processRateLimits } from "@composable-os/core/rate-limits";
import { servesManyClients } from "@composable-os/db/client-entries";
import { runnerCallerProps } from "@composable-os/db/client-proofs";
import { localSandbox } from "@composable-os/db/local-sandbox";
import { pooledDatabase } from "@composable-os/db/postgres-fleet";
import { s3Bucket } from "@composable-os/db/s3-bucket";
import Runner, {
  connectionsClient,
  minuteTick,
  type RunnerEntry,
  runnerJobKinds,
  type StartedConnections,
  startConnections,
  startRunner,
} from "@composable-os/runner/runner";
import { startApp } from "../server/app.ts";
import { type AppParts, hostFetch } from "../server/entry.ts";
import { type Held, processHeld } from "./held.ts";
import { pendingBindings } from "./pending.ts";
import { type HostSettings, runsWorker, SHUTDOWN_GRACE_MS, servesHttp } from "./settings.ts";
import { type BackgroundWorker, startWorker } from "./worker.ts";

export interface NodeHost {
  readonly settings: HostSettings;
  /** The deployment's environment, as the code reads it. */
  readonly env: Env;
  /** What the process holds: requests in flight and the work they started. */
  readonly held: Held;
  /** One request, through the app's entries. Refused once the host is closing. */
  fetch(request: Request): Promise<Response>;
  /** The `worker` role's background work, once it has started (null in a `web` process). */
  readonly worker: Promise<BackgroundWorker> | null;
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
  const sandbox = settings.sandbox === "local" ? localSandbox() : null;
  const env = {
    ...settings.vars,
    ...pendingBindings(),
    ...limits.bindings,
    ...(settings.bucket ? { BLOBS: s3Bucket(settings.bucket) } : {}),
    ...(sandbox ? { LOADER: sandbox } : {}),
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
          connectionString: settings.databaseUrl,
          hold: (work) => held.hold(work),
        }),
      )
    : null;
  worker?.catch((error: unknown) => console.error("cos-host: the worker did not start:", error));

  return {
    settings,
    env,
    held,
    worker,
    get closing() {
      return closing;
    },
    fetch(request) {
      if (closing) return Promise.resolve(closingResponse());
      return held.hold(async () => {
        await app.ready();
        return hostFetch(request, env, appCtx, parts);
      });
    },
    close(graceMs = SHUTDOWN_GRACE_MS) {
      closed ??= (async () => {
        closing = true;
        const stopping = worker?.then((started) => started.stop()).catch(() => {});
        clearInterval(sweep);
        const finished = await held.drain(graceMs);
        await stopping;
        sandbox?.close();
        await connections?.close().catch(() => {});
        await database.close().catch(() => {});
        return finished;
      })();
      return closed;
    },
  };
}
