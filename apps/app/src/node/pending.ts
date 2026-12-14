// The bindings the Node host has no version of yet (stage 68 step 7). The switch is built over
// steps 7 to 11 on one branch: each binding here is replaced by the step named beside it, and this
// list empties as they land. Stages 71 to 74 bring what is left: until then the host answers "not
// configured" for them (ADR 1310 decision 12). None is reached by sign-in and records.
//
// - `refused(name, by)`: any call fails, saying which step or stage brings it.
// - The rate limits allow every call until step 9 counts them in the process.
// - The two queues drop what is sent, logged once, until step 8 makes it jobs in the change's
//   own batch.
// - `OAUTH_KV`: an in-memory store until step 4's table is merged into the switch.

/** Which step of stage 68, or which stage, brings each binding to the Node host. */
export const PENDING_BINDINGS: Readonly<Record<string, string>> = Object.freeze({
  EXTENSION_WORKSPACE: "stage 68 step 3 (extension source as rows)",
  CODE_MODE_GATE: "stage 68 step 4 (the Code Mode lease)",
  OAUTH_KV: "stage 68 step 4 (the MCP OAuth store)",
  AUTOMATION_EVENTS: "stage 68 step 8 (jobs in the change's batch)",
  ROUTINE_DELIVERY: "stage 68 step 8 (routine-delivery jobs)",
  AUTOMATION_WORKFLOW: "stage 68 step 8 (the workflow engine)",
  HELLO_WORKFLOW: "stage 68 step 8 (deleted)",
  BLOBS: "stage 68 step 9 (files on S3)",
  LOADER: "stage 68 step 10 (the Sandbox port)",
  ASSISTANT: "stage 72 (the assistant)",
  AGENT_JOB: "stage 72 (the assistant)",
  BUILDER: "stage 72 (the builder chat)",
  LIVE_ROOM: "stage 74 (live screens)",
  INTEGRATION_HOST: "stage 73 (connections)",
  FAKE_ACCOUNT: "stage 73 (connections)",
  FAKE_PROVIDER: "stage 73 (connections)",
});

/** The rate limits the two `wrangler.jsonc` files declared: allowed until step 9 counts them. */
export const PENDING_RATE_LIMITS = [
  "MCP_RATE_LIMIT",
  "MCP_WRITE_RATE_LIMIT",
  "CODE_MODE_RATE_LIMIT",
  "CUSTOMER_RATE_LIMIT",
  "CUSTOMER_CODE_RATE_LIMIT",
  "CUSTOMER_CODE_ADDRESS_RATE_LIMIT",
  "CUSTOMER_CODE_NEW_RATE_LIMIT",
  "STAFF_FEED_RATE_LIMIT",
  "STAFF_FEED_ADDRESS_RATE_LIMIT",
  "CUSTOMER_FEED_RATE_LIMIT",
  "CUSTOMER_FEED_ADDRESS_RATE_LIMIT",
  "DESK_RATE_LIMIT",
  "PUBLIC_RATE_LIMIT",
  "PUBLIC_WRITE_RATE_LIMIT",
  "PUBLIC_CALLER_RATE_LIMIT",
  "PUBLIC_SHARED_RATE_LIMIT",
  "PUBLIC_ASSET_RATE_LIMIT",
  "PUBLIC_CODE_SURGE_RATE_LIMIT",
  "AUTOMATION_RATE_LIMIT",
] as const;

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

/** A queue producer that drops what it is sent, logged once per process. */
function droppingQueue(binding: string, log: (message: string) => void): object {
  let told = false;
  const drop = async () => {
    if (told) return;
    told = true;
    log(`${binding}: messages are dropped on the Node host until ${PENDING_BINDINGS[binding]}`);
  };
  return { send: drop, sendBatch: drop };
}

/** An in-memory key-value namespace with the methods the OAuth library uses. */
function memoryKv(): object {
  const values = new Map<string, { value: string; expires: number | null }>();
  const live = (key: string) => {
    const entry = values.get(key);
    if (entry?.expires && entry.expires <= Date.now()) {
      values.delete(key);
      return undefined;
    }
    return entry;
  };
  return {
    async get(key: string, type?: string | { type?: string }) {
      const entry = live(key);
      if (!entry) return null;
      const as = typeof type === "string" ? type : type?.type;
      // A key-value store's text, as the OAuth library put it: no database column.
      const text = entry.value;
      return as === "json" ? JSON.parse(text) : text;
    },
    async put(
      key: string,
      value: string,
      options?: { expirationTtl?: number; expiration?: number },
    ) {
      const expires = options?.expirationTtl
        ? Date.now() + options.expirationTtl * 1000
        : options?.expiration
          ? options.expiration * 1000
          : null;
      values.set(key, { value: String(value), expires });
    },
    async delete(key: string) {
      values.delete(key);
    },
    async list(options?: { prefix?: string; limit?: number; cursor?: string }) {
      const keys = [...values.keys()]
        .filter((name) => live(name) && name.startsWith(options?.prefix ?? ""))
        .sort()
        .map((name) => ({ name }));
      return { keys, list_complete: true, cacheStatus: null };
    },
  };
}

/** The pending bindings, as the Node host binds them until their step lands. */
export function pendingBindings(
  log: (message: string) => void = console.warn,
): Record<string, object> {
  const bindings: Record<string, object> = {};
  for (const name of Object.keys(PENDING_BINDINGS)) bindings[name] = refused(name);
  bindings.AUTOMATION_EVENTS = droppingQueue("AUTOMATION_EVENTS", log);
  bindings.ROUTINE_DELIVERY = droppingQueue("ROUTINE_DELIVERY", log);
  bindings.OAUTH_KV = memoryKv();
  for (const name of PENDING_RATE_LIMITS)
    bindings[name] = { limit: async () => ({ success: true }) };
  return bindings;
}
