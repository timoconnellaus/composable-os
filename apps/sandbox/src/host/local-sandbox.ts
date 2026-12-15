// The local sandbox (stage 68 step 10, rebuilt by stage 69 on the function's entry, ADR 1310
// decision 25): the Sandbox port on the developer's machine and in tests. The same as the
// deployment's (function-sandbox.ts) but for the invoker: a door on 127.0.0.1, and for each client
// a local function of its own (local-function.ts), child processes running the function's entry.
// It is not a security boundary: the Node host refuses COS_SANDBOX=local outside development and
// tests (apps/app/src/node/settings.ts), and the function's child refuses to start there too.
import type { Sandbox } from "@composable-os/db/sandbox";
import { createDoor } from "./door.ts";
import { functionSandbox } from "./function-sandbox.ts";
import { type LocalFunction, type LocalFunctionOptions, localFunction } from "./local-function.ts";

export interface LocalSandbox extends Sandbox {
  /** Ends every environment and the door (the host's shutdown). */
  close(): void;
}

/** The host's own code (a host of one client, development) runs in a function of this name. */
const HOST_FUNCTION = "(host)";

export function localSandbox(options: LocalFunctionOptions = {}): LocalSandbox {
  const door = createDoor({ bind: "127.0.0.1", port: 0 });
  const functions = new Map<string, LocalFunction>();
  const functionOf = (client: string): LocalFunction => {
    let found = functions.get(client);
    if (!found) {
      found = localFunction(options);
      functions.set(client, found);
    }
    return found;
  };
  const sandbox = functionSandbox({
    door,
    invoker: functionOf(HOST_FUNCTION),
    invokerFor: functionOf,
  });
  return {
    ...sandbox,
    close() {
      for (const fn of functions.values()) fn.close();
      functions.clear();
      void door.close();
    },
  };
}
