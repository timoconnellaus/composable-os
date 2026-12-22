// The TypeScript checker's entry (ADR 0043, stage 69). scripts/bundle.mjs bundles it with the
// compiler and the SDK declarations into generated/checker.txt, which the runner runs in the sandbox
// by the key "tsc@<typescript version>+<checker hash>" as the platform's own code (`ours`): it
// reads a client's source and runs none of it, so it stays loaded in the sandbox function's own
// process and the 3.5 MB compiler is parsed once per environment, never in the host's processes.
// The parsed declarations stay cached across checks (typecheck.ts). It is still a WorkerEntrypoint
// (the sandbox's entry shims `cloudflare:workers`) for the runner's Workers suites, whose Worker
// Loader refuses a plain class as the entrypoint, until stage 73 step 9.
import { WorkerEntrypoint } from "cloudflare:workers";
import { typecheckExtension } from "../extensions/typecheck.ts";

export default class Checker extends WorkerEntrypoint {
  /** Type-checks extension source against @composable-os/sdk; see typecheckExtension. */
  async check(files: Record<string, string>) {
    return typecheckExtension(files);
  }
}
