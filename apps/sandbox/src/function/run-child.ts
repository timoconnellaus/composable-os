// A run's process (stage 69, amendment of 2026-12-15): one run of a client's code, in a process of
// its own that the function's process started before the run and ends after it. So nothing one run
// leaves behind (module state, globals, timers) is there for the next run of the same client, the
// same user's or another's. Its globals are narrowed before any code is loaded (narrow.ts): no
// network, no `process`, no built-in modules, so no filesystem either.
//
// Messages, over the IPC channel:
//   parent → child  { t: "run", dir, mainModule, entrypoint, method, args, door }
//   child → parent  { t: "ready" }
//                   { t: "done", payload, memoryMb }   payload: the answer, as JSON text
import { enableCompileCache } from "node:module";
import { join } from "node:path";
import { type Answer, wireError } from "../protocol.ts";
import { callEntrypoint, type DoorAddress, importCode } from "./call.ts";
import { narrowRunGlobals } from "./narrow.ts";

interface RunMessage {
  t: "run";
  dir: string;
  mainModule: string;
  entrypoint: string | null;
  method: string;
  args: unknown[];
  door: DoorAddress;
}

const root = process.env.COS_RUN_ROOT;
if (!root) {
  process.stderr.write("A run's process is started by the sandbox function's own (COS_RUN_ROOT)\n");
  process.exit(1);
}
// Compiled code is cached by Node between runs' processes (the code itself is not).
enableCompileCache?.(join(root, "compile-cache"));
const kept = narrowRunGlobals();

/** The answer as Lambda's runtime would send it: JSON, or a failure when it is not JSON. */
function asJson(answer: Answer): string {
  try {
    return JSON.stringify(answer);
  } catch (error) {
    return JSON.stringify({
      ok: false,
      cold: answer.cold,
      error: {
        name: "Error",
        message: `The answer is not JSON: ${error instanceof Error ? error.message : String(error)}`,
      },
    });
  }
}

let ran = false;
kept.onMessage((value) => {
  const message = value as RunMessage;
  if (message?.t !== "run" || ran) return;
  ran = true;
  void (async (): Promise<Answer> => {
    try {
      const module = await importCode(message.dir, message.mainModule);
      const result = await callEntrypoint(module, message, kept.fetch);
      return result === undefined
        ? { ok: true, cold: false }
        : { ok: true, value: result, cold: false };
    } catch (error) {
      return { ok: false, error: wireError(error), cold: false };
    }
  })().then((answer) => {
    kept.send({ t: "done", payload: asJson(answer), memoryMb: kept.memoryMb() });
  });
});
kept.send({ t: "ready" });
