// The payments module of the connections process (stage 73 step 4) against an in-memory context,
// for its own tests (payments-module-*.test.ts): what the Worker's test host was. One deployment
// is shared by every `host()`: each bound provider's keys (the fake provider's books) and every
// event stored, as the Worker's ledger and events objects were. The runner's end-to-end files
// (payments.test.ts, subscriptions.test.ts, ...) drive the module through the real host.
import {
  type FakeLedgerState,
  FakePaymentsLedger,
  type FakeSubscriptionStep,
} from "../../../packages/gatekeeper-payments/src/fake.ts";
import { snapshotted } from "../../../packages/gatekeeper-payments/src/kv.ts";
import { advanceFakeSubscription } from "../../../packages/gatekeeper-payments/src/routes.ts";
import type {
  PaymentsEvent,
  PaymentsProviderName,
} from "../../../packages/gatekeeper-payments/src/types.ts";
import type {
  AccountContext,
  ActionDescription,
  ActionStatus,
  ApprovalQueue,
  InboundContext,
  Journal,
  ResourceContext,
  Session,
  Store,
} from "../src/connections/gatekeeper.ts";
import {
  paymentsDeliveriesSent,
  paymentsGatekeeper,
  paymentsMerchant,
} from "../src/connections/modules/payments.ts";

export const BASE = "https://crm.example.com/gatekeeper/payments";
export const FAKE_SECRET = "fake-payments-test-secret";
export const STRIPE_SECRET = "whsec_test_0123456789abcdef";

/** The process's settings in these tests, as the Worker's test config gave them. */
export const VARS: Record<string, string> = {
  STRIPE_API_BASE: "",
  STRIPE_ACCOUNT: "",
  PAYMENTS_FAKE_PROVIDER: "true",
  PAYMENTS_FAKE_WEBHOOK_SECRET: FAKE_SECRET,
  // Test values only. The Stripe provider's HTTP calls are tested with an injected fetch.
  STRIPE_SECRET_KEY: "sk_test_not_a_real_key",
  STRIPE_WEBHOOK_SECRET: STRIPE_SECRET,
};

export function memoryStore(map = new Map<string, unknown>()): Store {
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
    async list<T>() {
      return rows.map((r, i) => ({ action: i + 1, ...structuredClone(r) })) as {
        action: number;
        status: ActionStatus;
        body: T;
      }[];
    },
  };
}

type Observation = { title: string; description: string; fields?: unknown[] };

// --- The deployment -----------------------------------------------------------------------------

/** Each provider's resource keys, shared by every host (the fake's books among them). */
const states = new Map<PaymentsProviderName, Map<string, unknown>>();
/** Every event stored, by id, in order. */
const stored = new Map<string, PaymentsEvent>();
const received: PaymentsEvent[] = [];
const observations: Observation[] = [];
const submissions: [number, ActionDescription][] = [];
/** Each provider's action journal: one resource per provider, as one deployment had. */
const journals = new Map<PaymentsProviderName, Journal>();

function journalOf(provider: PaymentsProviderName): Journal {
  let journal = journals.get(provider);
  if (!journal) {
    journal = memoryJournal();
    journals.set(provider, journal);
  }
  return journal;
}

function stateOf(provider: PaymentsProviderName): Store {
  let map = states.get(provider);
  if (!map) {
    map = new Map();
    states.set(provider, map);
  }
  return memoryStore(map);
}

const account: AccountContext = {
  connectionId: "con_payments",
  vendor: "payments",
  account: memoryStore(),
  secrets: { get: async () => null, put: async () => {}, delete: async () => {} },
  baseUrl: BASE,
  vars: VARS,
};

function resourceOf(provider: PaymentsProviderName): ResourceContext {
  return {
    ...account,
    resource: {
      url: `payments://merchant/${provider}`,
      pattern: "payments://merchant/:provider",
      title: provider,
      tsType: "PaymentsSession",
      bindingName: "PAYMENTS",
      key: provider,
    },
    state: stateOf(provider),
    journal: journalOf(provider),
    fireHook: async () => {},
    async storeEvent(event) {
      if (stored.has(event.id)) return { duplicate: true };
      stored.set(event.id, event.payload as PaymentsEvent);
      received.push(event.payload as PaymentsEvent);
      return { duplicate: false };
    },
    recentEvents: async (limit) =>
      [...stored.entries()]
        .reverse()
        .slice(0, limit)
        .map(([id, payload]) => ({ id, type: payload.kind, payload })),
  };
}

/** The fake provider's books, as the Worker's ledger binding gave them to its tests. */
export function fakeLedger() {
  // The module's own lane for this resource's books: one call at a time, whoever calls.
  return snapshotted(
    `payments-ledger:${account.connectionId}:fake`,
    stateOf("fake"),
    (kv) => new FakePaymentsLedger(kv),
  );
}

export async function ledgerState(): Promise<FakeLedgerState> {
  return (await fakeLedger().state()) as FakeLedgerState;
}

/** The events stored for a provider's resource, newest first. */
export function recentEvents(provider: PaymentsProviderName, limit: number) {
  return resourceOf(provider).recentEvents(limit);
}

/** What a provider's routes counted (the resource's own `stats` key). */
export async function providerStats(provider: PaymentsProviderName) {
  return (
    (await stateOf(provider).get<{
      accepted: number;
      duplicates: number;
      rejected: number;
      ignored?: { foreign?: number; unreadable?: number };
    }>("stats")) ?? { accepted: 0, duplicates: 0, rejected: 0 }
  );
}

/** Moves a fake subscription on a step and delivers what it says, as the provider would. */
export async function advanceFake(ref: string, step: FakeSubscriptionStep) {
  return advanceFakeSubscription(await paymentsMerchant(resourceOf("fake")), ref, step);
}

/** A request at `/gatekeeper/payments/*`, answered as the connections process answers it. */
export async function paymentsFetch(request: Request): Promise<Response> {
  const context: InboundContext = {
    vendor: "payments",
    baseUrl: BASE,
    vars: VARS,
    stage: async () => {
      throw new Error("no connect flow");
    },
    flowOpen: async () => false,
    resourceByUrl: async (url) => {
      const match = /^payments:\/\/merchant\/(fake|stripe)$/.exec(url);
      return match ? resourceOf(match[1] as PaymentsProviderName) : null;
    },
  };
  const headers: Record<string, string> = {};
  request.headers.forEach((value, name) => {
    headers[name.toLowerCase()] = value;
  });
  const answer = await paymentsGatekeeper.inbound?.(context, {
    url: request.url,
    method: request.method,
    headers,
    body: new Uint8Array(await request.arrayBuffer()),
  });
  if (!answer) throw new Error("no inbound handler");
  // A redirect answers with no body.
  const body = answer.status >= 300 && answer.status < 400 ? null : answer.body;
  return new Response(body, { status: answer.status, headers: answer.headers });
}

// --- A host -------------------------------------------------------------------------------------

export type SessionMethod =
  | "provider"
  | "createCheckout"
  | "getPayment"
  | "readCheckout"
  | "expireCheckout"
  | "savedCard"
  | "prepareSavedCard"
  | "chargeSavedCard"
  | "refund"
  | "createSubscriptionCheckout"
  | "getSubscription"
  | "getSubscriptionCheckout"
  | "expireSubscriptionCheckout"
  | "cancelSubscription"
  | "resumeSubscription"
  | "changeSubscription"
  | "pauseSubscription"
  | "unpauseSubscription"
  | "voidPendingUpdate"
  | "addCharge"
  | "removeCharge"
  | "openPortal"
  | "updateCustomerEmail"
  | "registerReader"
  | "removeReader"
  | "listReaders"
  | "listPayouts"
  | "payoutLines"
  | "presentPayment"
  | "cancelPresented";

/**
 * A session on a provider's resource, as the host opens one: its approval queue records what it
 * is told. `asHost`: the session is the host's own orders call (`callAsHost`).
 */
export async function host(provider: PaymentsProviderName = "fake", asHost = false) {
  const resource = resourceOf(provider);
  const queue = {
    async authorizeObservation(description: Observation) {
      observations.push(structuredClone(description));
    },
    async submitAction(action: number, description: ActionDescription) {
      submissions.push([action, structuredClone(description)]);
    },
    isHostOrders: async () => asHost,
  } as unknown as ApprovalQueue;
  const session = paymentsGatekeeper.session({ ...resource, queue }) as Session &
    Record<SessionMethod, (...args: unknown[]) => Promise<unknown>>;
  return {
    async call(method: SessionMethod, args: unknown[]): Promise<unknown> {
      // Plain data in and out, as the local call carries it.
      return structuredClone(await session[method](...structuredClone(args)));
    },
    async apply(action: number): Promise<void> {
      await paymentsGatekeeper.apply(resource, action, {});
    },
    async reject(action: number): Promise<void> {
      await paymentsGatekeeper.reject(resource, action);
    },
    types: async () => paymentsGatekeeper.types(),
    /** No payments action is auto-approvable: money moves, or a plan or device changes. */
    autoApprovable: async () => [] as string[],
    /** A bound payment account delivers every verified event: there is no hook to bind. */
    async bindAndEnable(): Promise<void> {
      await session.subscribe?.();
    },
    async recorded() {
      await paymentsDeliveriesSent();
      return { received, observations, submissions };
    },
  };
}
export type Host = Awaited<ReturnType<typeof host>>;

let counter = 0;
export function unique(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}`;
}
