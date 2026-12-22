// The runner, called in process (stage 68 step 7): the Node host constructs the runner's entry once
// and binds it as RUNNER (src/node/host.ts), so `runner(env)` is the object itself and every call
// is a function call. There is no service binding and no network door between the app and the
// runner. `RunnerRpc` (the runner's own exported interface) stays as its type.
import type { RunnerRpc } from "@composable-os/runner/rpc";

/** What RUNNER is bound to: the runner itself. */
export type RunnerBinding = RunnerRpc;

export function runner(env: { RUNNER: RunnerBinding }): RunnerRpc {
  return env.RUNNER;
}
