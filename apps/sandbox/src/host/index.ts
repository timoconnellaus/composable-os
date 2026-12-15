// @composable-os/sandbox, the host's side (stage 69): the door, the Sandbox port over a sandbox
// function, Lambda's invoker and the local sandbox. The function's own entry is src/function,
// built into dist/function by scripts/build.mjs.

export type { ProbeItem, ProbeReport } from "../probe.ts";
export {
  checkHostPermissions,
  type PermissionTargets,
  type ProbeOutcome,
  type ProbeRequest,
  probeChecksFunction,
  probeSandboxFunction,
} from "./boundary.ts";
export {
  CHECKS_DEADLINE_MS,
  CHECKS_MARGIN_MS,
  type ChecksFunctionOptions,
  type ChecksInvoker,
  type ChecksOutcome,
  type ChecksPort,
  checksFunction,
  type LambdaChecksInvokerOptions,
  lambdaChecksInvoker,
} from "./checks.ts";
export { createDoor, type Door, type DoorOptions, type DoorRun, type OpenRun } from "./door.ts";
export { type FunctionSandboxOptions, functionSandbox } from "./function-sandbox.ts";
export type { InvokeResult, Invoker } from "./invoker.ts";
export { type LambdaInvokerOptions, lambdaInvoker, parseReport } from "./lambda.ts";
export { type LocalFunction, type LocalFunctionOptions, localFunction } from "./local-function.ts";
export { type LocalSandbox, localSandbox } from "./local-sandbox.ts";
