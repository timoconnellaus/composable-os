// What the app's Node host sees of the runner's code (stage 68 step 7): the runner's entry, which
// the host constructs once and binds as RUNNER, and `startRunner`. The app's type check reads this
// file in place of runner.ts (package.json's `exports`, the `types` condition), so the runner's
// source is checked against its own `Env` only, by its own typecheck; runner.ts checks that its
// class matches this shape (`ENTRY_SHAPE`).
import type { JobKind } from "@composable-os/core/queue";
import type { RunnerRpc } from "./rpc.ts";

/** The runner's entry, as the host holds it: its RPC methods. */
export type RunnerEntry = RunnerRpc;

declare const Runner: new (ctx: ExecutionContext, env: never) => RunnerEntry;
export default Runner;

/** Sets the runner up once, from the deployment's own environment, before its first call. */
export function startRunner(env: never): void;

/** The runner's job kinds in one scope's environment (stage 68 step 8). */
export function runnerJobKinds(env: never): JobKind<never>[];

/** The runner's minute schedule for one client (stage 68 step 8). */
export function minuteTick(env: never, at: Date): Promise<unknown>;

/** The connections process in this process (stage 73): its in-process binding and its socket. */
export interface StartedConnections {
  readonly binding: object;
  readonly ready: Promise<void>;
  close(): Promise<void>;
}

/** Starts the connections process for `env`, serving `socket` when given (connections/node.ts). */
export function startConnections(
  env: never,
  options: { key: string | undefined; socket: string | null },
): StartedConnections;

/** The local call to the connections process listening at `socket`. */
export function connectionsClient(socket: string): object;
