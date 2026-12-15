// The bindings the Node host has no version of yet (stage 68 step 7). The switch is built over
// steps 7 to 11 on one branch: each binding here is replaced by the step named beside it, and this
// list empties as they land. Stages 71 to 74 bring what is left: until then the host answers "not
// configured" for them (ADR 1310 decision 12). None is reached by sign-in and records.
//
// - `refused(name, by)`: any call fails, saying which step or stage brings it.
// Steps 3, 4 and 8 need none: extension source, Code Mode's lease, the MCP OAuth store, jobs and
// workflow instances are rows; so are agents (stage 72 step 4, their slices on the queue). The
// assistant's threads and the builder's chat are rows too, with what a process keeps of them bound
// by host.ts (stage 72 step 3).

/** Which step of stage 68, or which stage, brings each binding to the Node host. */
export const PENDING_BINDINGS: Readonly<Record<string, string>> = Object.freeze({
  LOADER: "stage 69 (the sandbox function); in development COS_SANDBOX=local",
  // The connections process (CONNECTIONS) answers core's port, the host's own mail on a host of
  // many clients included (step 6); nothing on Node reaches the old host, which the Workers host
  // and the files still on the Workers pool keep until step 9 deletes it.
  INTEGRATION_HOST: "stage 73 step 9 (the old host deleted)",
});

/** Thrown by a binding the Node host has no version of yet. */
export class NotOnNodeYetError extends Error {
  constructor(binding: string, member: string) {
    super(
      `${binding}.${member} is not on the Node host yet: ${PENDING_BINDINGS[binding] ?? "a later step"}`,
    );
    this.name = "NotOnNodeYetError";
  }
}

/** A binding any use of which fails, saying what brings it. */
export function refused(binding: string): object {
  return new Proxy(
    {},
    {
      get(_target, member) {
        // Not a thenable, and not anything a log or an inspector reads.
        if (typeof member === "symbol" || member === "then" || member === "toJSON")
          return undefined;
        return () => {
          throw new NotOnNodeYetError(binding, member);
        };
      },
    },
  );
}

/** The pending bindings, as the Node host binds them until their step lands. */
export function pendingBindings(): Record<string, object> {
  const bindings: Record<string, object> = {};
  for (const name of Object.keys(PENDING_BINDINGS)) bindings[name] = refused(name);
  return bindings;
}
