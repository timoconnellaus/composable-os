// The email-send module of the connections process (stage 73 step 6) against an in-memory context,
// for its own tests (email-send-module-*.test.ts): what the Worker's test host was. Each `host`
// is a fresh sender resource (its own keys and journal), its approval queue answers as the test
// opens it, and SES is the fake SES (fake-ses.ts). The runner's end-to-end files (routine-mail,
// sign-in-mail, ...) drive the module through the real host.
import type { ClientRecord } from "@composable-os/db/registry";
// The directory builds a client's environment; only it may, so a test reaches the builder itself.
import { buildClientEnvironment } from "../../../packages/db/src/client-environment-build.ts";
import type { OutgoingEmail } from "../../../packages/gatekeeper-email-send/src/transport.ts";
import type {
  AccountContext,
  ActionDescription,
  ActionStatus,
  ApprovalQueue,
  Journal,
  ResourceContext,
  Session,
  Store,
} from "../src/connections/gatekeeper.ts";
import { emailSendGatekeeper } from "../src/connections/modules/email-send.ts";
import { fakeSes, outbox } from "./fake-ses.ts";

/** A field of an action's description, as the approval queue shows it. */
export type ActionField = NonNullable<ActionDescription["fields"]>[number];

/** The process's settings in these tests, as the Worker's test config gave them. */
const VARS = {
  ALLOWED_SENDER_DOMAINS: "example.com, Example.org",
  INTERNAL_DOMAINS: "example.com,corp.example.com",
  // No keys: the transport signs with the box's role, which the fake SES answers for.
  SES_FETCHER: fakeSes,
} as unknown as Record<string, string | undefined>;

function memoryStore(map = new Map<string, unknown>()): Store {
  return {
    async get<T>(key: string) {
      return (map.has(key) ? structuredClone(map.get(key)) : null) as T | null;
    },
    async put(key, value) {
      map.set(key, structuredClone(value));
    },
    async delete(key) {
      map.delete(key);
    },
    async list<T>(prefix = "") {
      return [...map.entries()]
        .filter(([k]) => k.startsWith(prefix))
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => [k, structuredClone(v)]) as [string, T][];
    },
  };
}

function memoryJournal(): Journal {
  const rows: { status: ActionStatus; body: unknown }[] = [];
  return {
    async add(body) {
      rows.push({ status: "pending", body: structuredClone(body) });
      return rows.length;
    },
    async get<T>(action: number) {
      const row = rows[action - 1];
      return row ? (structuredClone(row) as { status: ActionStatus; body: T }) : null;
    },
    async set(action, status, body) {
      const row = rows[action - 1];
      if (!row) throw new Error(`No action ${action}`);
      row.status = status;
      if (body !== undefined) row.body = structuredClone(body);
    },
    async list<T>(status?: ActionStatus) {
      return rows
        .map((r, i) => ({ action: i + 1, ...structuredClone(r) }))
        .filter((r) => status === undefined || r.status === status) as {
        action: number;
        status: ActionStatus;
        body: T;
      }[];
    },
  };
}

// --- What the fakes saw -------------------------------------------------------------------------

/** Every email the fake SES received since the last reset, in order. */
export const sentEmails: OutgoingEmail[] = [];
/** Every action the fake approval queue received, as `[id, description]`. */
export const submissions: [number, ActionDescription][] = [];
/** Every observation the fake approval queue authorized. */
export const observations: { title: string; description: string; fields?: unknown[] }[] = [];
/** Knobs for the fake SES: `failNext` answers the next send with a 500 (outcome unknown). */
export const fakeEmail = {
  set failNext(value: boolean) {
    if (value) outbox.failNext("InternalFailure", 500);
  },
};

let seen = 0;

/** What the fake SES received since the last look, moved into `sentEmails`. */
async function collect(): Promise<void> {
  const all = (await outbox.list()) as OutgoingEmail[];
  sentEmails.push(...all.slice(seen));
  seen = all.length;
}

export async function resetFakes(): Promise<void> {
  await collect();
  sentEmails.length = 0;
  submissions.length = 0;
  observations.length = 0;
}

// --- A host -------------------------------------------------------------------------------------

export interface OpenOptions {
  autoApply?: boolean;
  hostSignIn?: boolean;
  hostRoutine?: { siteOrigin: string | null; replyTo?: string | null };
  hostAgreement?: boolean;
  /** The host's purpose the queue answers (`agreements`, `routine-mail`, …). */
  hostPurpose?: string;
  /** Who the host says is calling (`callerKeySpace`); absent, the queue does not say. */
  callerKeySpace?: string;
  /**
   * How the queue answers consent (ADR 0678): who it drops and each address's stop link, or its
   * plain refusal. Absent: a host older than it.
   */
  contact?: { drop: string[]; stops: Record<string, string> } | "refuse";
  /** A client on a host of many clients (stage 66) and its verified sender domains. */
  perClient?: { domains: string[] };
}

const clientRecord = (id: string): ClientRecord =>
  ({
    id,
    environment: "live",
    status: "active",
    tier: "standard",
    repository: null,
    locationHint: null,
    schemaVersion: null,
    secretGeneration: "a1".repeat(16),
    imported: false,
  }) as ClientRecord;

let clients = 0;

/** A client's environment on a host of many clients: its own sender domains, and nothing else. */
function clientVars(domains: string[]): Record<string, string | undefined> {
  clients += 1;
  return buildClientEnvironment(
    {
      COS_PROPS_KEY: "email-send-module-test-props-key-0123456789",
      COS_HOST_ENVIRONMENT: "live",
      COS_BINDING_KEY: "email-send-module-test-binding-key-0123456789",
      ...VARS,
    } as never,
    {
      client: clientRecord(`gym-${clients}`),
      settings: {},
      database: {} as never,
      senderDomains: domains,
    },
  ) as unknown as Record<string, string | undefined>;
}

/** A host with a fresh resource: what `env.TEST_HOST.getByName(...)` gave the Worker's tests. */
export class TestHost {
  #resource: ResourceContext | undefined;
  #session: Session | undefined;
  #contactAsked: { to: string[]; purpose: unknown }[] = [];
  /** The account a client's environment gives (`perClient`), or the deployment's. */
  #account: AccountContext | undefined;

  async contactAsked(): Promise<{ to: string[]; purpose: unknown }[]> {
    return this.#contactAsked;
  }

  /** The sender's own keys and journal: kept when the same host opens again, as a facet's were. */
  #state = memoryStore();
  #journal = memoryJournal();
  #queue: ApprovalQueue | undefined;

  /**
   * Binds `url` and opens a session, as the host does; opened again, the same sender (its keys and
   * journal) with a queue that answers as `options` say.
   */
  async open(url: string, options: OpenOptions = {}) {
    const vars = options.perClient ? clientVars(options.perClient.domains) : VARS;
    const account: AccountContext = {
      connectionId: "con_email",
      vendor: "email-send",
      account: memoryStore(),
      secrets: { get: async () => null, put: async () => {}, delete: async () => {} },
      baseUrl: "https://crm.example.com/gatekeeper/email-send",
      vars,
      ...(options.perClient ? { processVars: VARS } : {}),
    };
    this.#account = account;
    const description = await emailSendGatekeeper.bind(account, url);
    const resource: ResourceContext = {
      ...account,
      resource: { ...description, key: description.url },
      state: this.#state,
      journal: this.#journal,
      fireHook: async () => {},
      storeEvent: async () => ({ duplicate: false }),
      recentEvents: async () => [],
    };
    this.#resource = resource;
    const asked = this.#contactAsked;
    const contact = options.contact;
    const queue = {
      hostPurpose: async () => options.hostPurpose ?? null,
      callerKeySpace: async () => options.callerKeySpace ?? "",
      isHostAgreementMail: async () => options.hostAgreement === true,
      hostRoutineMail: async () => options.hostRoutine ?? null,
      isHostSignInMail: async () => options.hostSignIn === true,
      ...(contact === undefined
        ? {}
        : {
            async contactCheck(input: { to: string[]; purpose?: unknown }) {
              asked.push({ to: input.to, purpose: input.purpose });
              if (contact === "refuse") {
                throw new Error(
                  "Refused: recipient_stopped. The recipient cannot be contacted this way.",
                );
              }
              const allowed = input.to.filter((a) => !contact.drop.includes(a));
              return {
                allowed: allowed.map((a) => ({ to: a, stop: contact.stops[a] !== undefined })),
                dropped: input.to.length - allowed.length,
              };
            },
          }),
      submitAction: async (action: number, d: ActionDescription) => {
        submissions.push([action, structuredClone(d)]);
        if (d.autoApprovable === true && options.autoApply) {
          await emailSendGatekeeper.apply(this.#requireResource(), action, {});
          await collect();
        }
      },
      async authorizeObservation(d: { title: string; description: string; fields?: unknown[] }) {
        observations.push(structuredClone(d));
      },
    } as unknown as ApprovalQueue;
    this.#queue = queue;
    this.#session = emailSendGatekeeper.session({ ...resource, queue });
    return description;
  }

  /** Calls a session method with arguments that may be anything, as extension code can. */
  async call(method: string, args: unknown[]): Promise<unknown> {
    const session = this.#requireSession() as unknown as Record<
      string,
      (...args: unknown[]) => Promise<unknown>
    >;
    const fn = session[method];
    if (typeof fn !== "function") throw new Error(`No session method ${method}`);
    try {
      return structuredClone(await fn(...args));
    } finally {
      await collect();
    }
  }

  async apply(id: number): Promise<void> {
    await this.applyStoppable(id, undefined);
  }

  /** Applies a stoppable send with the host's stop links (ADR 0678). */
  async applyStoppable(id: number, links: unknown): Promise<void> {
    try {
      await emailSendGatekeeper.apply(
        this.#requireResource(),
        id,
        links === undefined ? {} : { links: links as Record<string, string> },
      );
    } finally {
      await collect();
    }
  }

  /**
   * The client's verified sender domains change (a domain verified or lost since a send was
   * queued): the same resource, read with the client's environment as it is now.
   */
  async clientDomainsNow(domains: string[]): Promise<void> {
    const resource = this.#requireResource();
    const now = { ...resource, vars: clientVars(domains), processVars: VARS };
    this.#resource = now;
    if (this.#queue) this.#session = emailSendGatekeeper.session({ ...now, queue: this.#queue });
  }

  async reject(id: number): Promise<void> {
    await emailSendGatekeeper.reject(this.#requireResource(), id);
  }

  /** What a resource picker asks (`allowedDomains`). */
  async configure(method: string): Promise<unknown> {
    if (!this.#account) throw new Error("open() first");
    return emailSendGatekeeper.configure?.(
      this.#account,
      "email-send://sender/:address",
      method,
      [],
    );
  }

  async types(): Promise<string> {
    return emailSendGatekeeper.types();
  }

  /** Writes `value` at `key` in the resource's own keys. */
  async seed(key: string, value: unknown): Promise<void> {
    await this.#requireResource().state.put(key, value);
  }

  #requireResource(): ResourceContext {
    if (!this.#resource) throw new Error("open() first");
    return this.#resource;
  }

  #requireSession(): Session {
    if (!this.#session) throw new Error("open() first");
    return this.#session;
  }
}

/** Stands in for the Worker tests' `env`: `env.TEST_HOST.getByName(name)` is a fresh host. */
export const env = {
  TEST_HOST: { getByName: (_name: string) => new TestHost() },
};
