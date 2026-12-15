// The local sandbox's function (stage 69, ADR 1310 decision 25): one child process is one
// execution environment of a client's function, running the entry the deployed function runs
// (entry.ts), one invocation at a time, each run of a client's code in a process of its own
// (run-child.ts). The parent (src/host/local-function.ts) starts it with a temporary directory of
// its own and an environment with nothing of the host's in it.
//
// It has no network rules, so it is no boundary: it refuses to start outside development and
// tests (NODE_ENV), as the host refuses COS_SANDBOX=local there.
//
// Messages, over the IPC channel:
//   parent → child  { t: "invoke", id, payload }          payload: the invocation, as JSON text
//   child → parent  { t: "ready" }
//                   { t: "answer", id, payload, memoryMb }  payload: the answer, as JSON text
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createEntry } from "./entry.ts";
import { resolveHooks } from "./narrow.ts";
import { runProcesses } from "./run-processes.ts";

const mode = process.env.NODE_ENV;
if (mode !== "development" && mode !== "test") {
  process.stderr.write(
    "The local sandbox runs code with no network rules: only with NODE_ENV=development or test\n",
  );
  process.exit(1);
}

const root = join(tmpdir(), "cos");
resolveHooks({ builtins: true });
const runs = runProcesses({
  script: fileURLToPath(new URL("./run-child.ts", import.meta.url).href),
  root,
});
const entry = createEntry({ root, fetch: globalThis.fetch.bind(globalThis), runs });

process.on("message", (message: { t?: string; id?: number; payload?: string }) => {
  if (message.t !== "invoke" || typeof message.payload !== "string") return;
  let invocation: unknown;
  try {
    // postgres-forms: an IPC message's text, not a jsonb column
    invocation = JSON.parse(message.payload);
  } catch {
    invocation = null;
  }
  void entry.handle(invocation).then(({ memoryMb, ...answer }) => {
    let payload: string;
    try {
      payload = JSON.stringify(answer);
    } catch {
      payload = JSON.stringify({
        ok: false,
        cold: answer.cold,
        error: { name: "Error", message: "The answer is not JSON" },
      });
    }
    process.send?.({
      t: "answer",
      id: message.id,
      payload,
      memoryMb: memoryMb ?? Math.round(process.memoryUsage().rss / 2 ** 20),
    });
  });
});
process.on("disconnect", () => {
  runs.close();
  process.exit(0);
});
process.send?.({ t: "ready" });
