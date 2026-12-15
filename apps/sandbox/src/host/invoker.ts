// How the host invokes a sandbox function (stage 69 step 3): Lambda's Invoke (lambda.ts) or a
// local child process (local-function.ts), behind one shape.
import type { SandboxReport } from "@composable-os/db/sandbox";
import type { Answer, Invocation, ProbeInvocation } from "../protocol.ts";

export type InvokeResult =
  | { ok: true; answer: Answer; report: SandboxReport | null }
  | {
      ok: false;
      /** `throttled`: the function is at its concurrency; `crashed`: anything else. */
      failure: "throttled" | "crashed";
      message: string;
      report: SandboxReport | null;
    };

export interface Invoker {
  invoke(invocation: Invocation | ProbeInvocation): Promise<InvokeResult>;
}
