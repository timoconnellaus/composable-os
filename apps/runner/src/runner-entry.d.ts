// What the app's Node host sees of the runner's code (stage 68 step 7): the runner's entry, which
// the host constructs once and binds as RUNNER, and `startRunner`. The app's type check reads this
// file in place of runner.ts (package.json's `exports`, the `types` condition), so the runner's
// source is checked against its own `Env` only, by its own typecheck; runner.ts checks that its
// class matches this shape (`ENTRY_SHAPE`).
import type { RunnerRpc } from "./rpc.ts";

/** The runner's entry, as the host holds it: its RPC methods, and its minute tick. */
export interface RunnerEntry extends RunnerRpc {
  scheduled(controller: ScheduledController): Promise<void>;
}

declare const Runner: new (ctx: ExecutionContext, env: never) => RunnerEntry;
export default Runner;

/** Sets the runner up once, from the deployment's own environment, before its first call. */
export function startRunner(env: never): void;
