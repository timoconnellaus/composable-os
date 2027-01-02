// The payments gatekeeper as a module of the connections process (stage 73 step 4, ADR 0429 and
// ADR 1310 decision 17). The org takes money on the provider's own hosted page, so card details
// never reach the host. Each provider is one resource, `payments://merchant/<provider>`; its
// session opens checkouts (an observation: no money moves), submits refunds, subscription changes,
// card readers and a customer's new email as actions a person or the host's own call applies,
// and reads payouts for the host's finance reports. The provider code (Stripe, the fake provider,
// the routes, the guards) is packages/gatekeeper-payments's, unchanged in what it does.
//
// What the Worker kept in its Durable Objects is here rows in the client's schema: each verified
// event stored once under its id with the job that delivers it to its order (store.ts,
// deliver.ts), the action journal in core_connection_action, the fake provider's books and Stripe's
// cached ids under the resource's own keys, and the counts. The client's Stripe keys are sealed in
// core_connection_secret, set through the configurator (`setStripeKeys`) and never read back;
// where none is set, the process's own STRIPE_* settings stand in, as the Worker's secrets did.

import type { CrmDb } from "@composable-os/db";
import { clientOf } from "@composable-os/db/client-environment";
import { sql } from "kysely";
import {
  ActionApplyError,
  ActionOutcomeUnknownError,
  taggedApplyError,
} from "../../../../../packages/gatekeeper-payments/src/errors.ts";
import {
  type FakeLedger,
  FakePaymentsLedger,
  FakeProvider,
} from "../../../../../packages/gatekeeper-payments/src/fake.ts";
import { Snapshot, snapshotted } from "../../../../../packages/gatekeeper-payments/src/kv.ts";
import { formatMinor } from "../../../../../packages/gatekeeper-payments/src/money.ts";
import {
  assertProviderAvailable,
  fakeEnabled,
  fakeWebhookSecret,
  type PaymentProvider,
  type PaymentsSettings,
  PROVIDER_TITLES,
  stripeAccount,
  stripeApiBase,
  stripeSecretKey,
  stripeWebhookSecret,
  unavailableReason,
} from "../../../../../packages/gatekeeper-payments/src/provider.ts";
import {
  backToAppUrl,
  deliverFakeEvent,
  handleRequest,
  type Merchant,
  payFakeCheckout,
  stepFakeSubscription,
} from "../../../../../packages/gatekeeper-payments/src/routes.ts";
import { StripeProvider } from "../../../../../packages/gatekeeper-payments/src/stripe.ts";
import type {
  PaymentsEvent,
  PaymentsPayoutsFailed,
  PaymentsProviderName,
} from "../../../../../packages/gatekeeper-payments/src/types.js";
import TYPES_CODE from "../../../../../packages/gatekeeper-payments/src/types.txt";
import {
  assertProviderName,
  assertProviderRef,
  assertReaderRef,
  MERCHANT_URL_PATTERN,
  merchantUrl,
  PROVIDER_NAMES,
  parseAddChargeInput,
  parseCancelSubscriptionInput,
  parseChangeSubscriptionInput,
  parseCheckoutInput,
  parseCustomerEmailInput,
  parseListPayoutsInput,
  parsePauseSubscriptionInput,
  parsePayoutLinesInput,
  parsePortalInput,
  parsePresentInput,
  parseRefundInput,
  parseRegisterReaderInput,
  parseRemoveChargeInput,
  parseRemoveReaderInput,
  parseResumeSubscriptionInput,
  parseSavedCardInput,
  parseSavedCardOwner,
  parseSubscriptionCheckoutInput,
  parseUnpauseSubscriptionInput,
  parseVoidUpdateInput,
  providerFromUrl,
  RETURN_TO_APP,
  validInstant,
} from "../../../../../packages/gatekeeper-payments/src/validate.ts";
import type {
  AccountContext,
  ApprovalQueue,
  Gatekeeper,
  ResourceContext,
  Session,
  SessionContext,
  Store,
} from "../gatekeeper.ts";
import { stateStore } from "../store.ts";
import { ACTIONS, type ActionName, every, type StoredAction } from "./payments-actions.ts";

/** The names the client's Stripe keys are sealed under. */
const STRIPE_SECRET_KEY = "stripe:secret-key";
const STRIPE_WEBHOOK_SECRET = "stripe:webhook-secret";
/** The account's Stripe connected account id (`acct_…`), when it has one. Not a secret. */
const STRIPE_ACCOUNT_KEY = "stripe:account";

/** Where the resource keeps Stripe's cached ids (tax locations, the portal's configuration). */
const STRIPE_CACHE = "stripe:";
/** The counts of what the routes received. */
const STATS_KEY = "stats";

type Stats = {
  accepted: number;
  duplicates: number;
  rejected: number;
  /** Verified subscription events not delivered, by why (ADR 0485). */
  ignored?: { foreign?: number; unreadable?: number };
};

const NO_STATS: Stats = { accepted: 0, duplicates: 0, rejected: 0 };

/** What a pretend subscription's schedule may do next (the fake provider's own steps). */
const PRETEND_STEPS = ["renew", "fail", "retry_fail", "recover", "give_up", "pause_ends"] as const;
type PretendSubscriptionStep = (typeof PRETEND_STEPS)[number];

/** Deliveries the fake provider sends after a call returns, kept so none is dropped unseen. */
const sending = new Set<Promise<unknown>>();

/** Waits for the fake provider's deliveries still on their way (tests). */
export async function paymentsDeliveriesSent(): Promise<void> {
  while (sending.size) await Promise.allSettled([...sending]);
}

function keep(work: Promise<unknown>): void {
  const tracked = work.catch(() => undefined).finally(() => sending.delete(tracked));
  sending.add(tracked);
}

/**
 * The process's own payments settings a client may read: on a host of one business, all of them
 * (its Stripe keys stand in until the connection has its own, as the Worker's secrets did); on a
 * host of many, none, so one client never takes payments on another's (the operator's) account
 * and the fake provider stays off (ADR 0616).
 */
function processVars(vars: AccountContext["vars"]): AccountContext["vars"] {
  return clientOf(vars) === null ? vars : {};
}

/**
 * The settings a connection's payments read: the process's own for the client, with the
 * connection's sealed Stripe keys and connected account over them.
 */
async function settingsOf(account: AccountContext): Promise<PaymentsSettings> {
  const vars = processVars(account.vars);
  const [secretKey, webhookSecret, connected] = await Promise.all([
    account.secrets.get(STRIPE_SECRET_KEY),
    account.secrets.get(STRIPE_WEBHOOK_SECRET),
    account.account.get<string>(STRIPE_ACCOUNT_KEY),
  ]);
  return {
    BASE_URL: account.baseUrl,
    STRIPE_API_BASE: vars.STRIPE_API_BASE,
    STRIPE_ACCOUNT: connected ?? vars.STRIPE_ACCOUNT,
    STRIPE_SECRET_KEY: secretKey ?? vars.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: webhookSecret ?? vars.STRIPE_WEBHOOK_SECRET,
    PAYMENTS_FAKE_PROVIDER: vars.PAYMENTS_FAKE_PROVIDER,
    PAYMENTS_FAKE_WEBHOOK_SECRET: vars.PAYMENTS_FAKE_WEBHOOK_SECRET,
  };
}

async function count(resource: ResourceContext, change: (stats: Stats) => void): Promise<void> {
  const stats = structuredClone((await resource.state.get<Stats>(STATS_KEY)) ?? NO_STATS);
  change(stats);
  await resource.state.put(STATS_KEY, stats);
}

/** The fake provider's books of one bound fake resource, one call at a time. */
function ledgerOf(resource: ResourceContext): FakeLedger {
  return ledgerAt(resource.connectionId, resource.resource.key, resource.state);
}

function ledgerAt(connectionId: string, resourceKey: string, state: Store): FakeLedger {
  return snapshotted(
    `payments-ledger:${connectionId}:${resourceKey}`,
    state,
    (kv) => new FakePaymentsLedger(kv),
  );
}

/** What the routes and the fake provider reach of a bound resource (and its tests). */
export async function paymentsMerchant(resource: ResourceContext): Promise<Merchant> {
  return merchantOf(resource, await settingsOf(resource));
}

/** What the routes and the fake provider reach of one bound resource. */
function merchantOf(resource: ResourceContext, settings: PaymentsSettings): Merchant {
  return {
    settings,
    async receive(eventId: string, events: PaymentsEvent[]) {
      let duplicate = false;
      for (const [index, event] of events.entries()) {
        const id = events.length === 1 ? eventId : `${eventId}#${index}`;
        const stored = await resource.storeEvent({ id, type: event.kind, payload: event });
        if (index === 0) duplicate = stored.duplicate;
      }
      await count(resource, (s) => {
        if (duplicate) s.duplicates++;
        else s.accepted++;
      });
      return { duplicate };
    },
    countRejected: () =>
      count(resource, (s) => {
        s.rejected++;
      }),
    countIgnored: (why) =>
      count(resource, (s) => {
        s.ignored = { ...s.ignored, [why]: (s.ignored?.[why] ?? 0) + 1 };
      }),
    ledger: () => ledgerOf(resource),
  };
}

/**
 * Runs `work` with the provider of `name` for `resource`: refused when the deployment has not set
 * it up. Stripe's cached ids are read before and written back after.
 */
async function withProvider<T>(
  resource: ResourceContext,
  name: PaymentsProviderName,
  work: (provider: PaymentProvider) => Promise<T>,
  known?: Promise<PaymentsSettings>,
): Promise<T> {
  const settings = await (known ?? settingsOf(resource));
  assertProviderAvailable(settings, name);
  if (name === "fake") {
    const merchant = merchantOf(resource, settings);
    return work(
      new FakeProvider({
        ledger: merchant.ledger(),
        baseUrl: settings.BASE_URL ?? resource.baseUrl,
        webhookSecret: fakeWebhookSecret(settings),
        deliver: (body) => deliverFakeEvent(merchant, body),
        defer: keep,
      }),
    );
  }
  const cache = await Snapshot.load(resource.state, STRIPE_CACHE);
  const taxLocations = {
    get: (key: string) => cache.get<string>(key),
    put: (key: string, id: string) => cache.put(key, id),
  };
  try {
    return await work(
      new StripeProvider({
        secretKey: stripeSecretKey(settings),
        webhookSecret: stripeWebhookSecret(settings),
        apiBase: stripeApiBase(settings),
        account: stripeAccount(settings),
        taxLocations,
        store: taxLocations,
      }),
    );
  } finally {
    await cache.flush(resource.state);
  }
}

// =======================================================================================
// The actions, journalled in core_connection_action.

/** What the journal keeps of one action. */
type JournalBody = StoredAction & {
  /** Taken before the provider is called: a claim found later means the outcome is unknown. */
  claimed?: boolean;
  /** A terminal failure: every later apply answers with it, and calls no provider. */
  failed?: { outcome: "refused" | "unknown"; message: string };
};

const UNKNOWN_OUTCOME =
  "The provider may have acted on this before the call was cut off: check the provider before " +
  "asking again.";

/** Journals an action and submits it to the session's approval queue. */
async function submit(context: SessionContext, kind: ActionName, stored: StoredAction) {
  const action = ACTIONS[kind];
  const body: JournalBody = structuredClone(stored);
  const id = await context.journal.add(body);
  const { title, description, fields, descriptionIsComplete } = action.describe(stored as never);
  try {
    await context.queue.submitAction(id, {
      title,
      description,
      ...(fields?.length ? { fields } : {}),
      ...(descriptionIsComplete ? { descriptionIsComplete } : {}),
      implementsRevert: false,
      // Money moves, or a customer's plan or device changes: never auto-approvable.
      autoApprovable: false,
      actionKind: action.kind,
    });
  } catch (error) {
    // Refused by the host: never queued, and nothing to apply.
    await context.journal.set(id, "rejected");
    throw error;
  }
  return id;
}

async function wasApplied(context: ResourceContext, id: number): Promise<boolean> {
  return (await context.journal.get(id))?.status === "applied";
}

/** Sends one action to its provider, once. */
async function send(context: ResourceContext, stored: StoredAction): Promise<void> {
  let settings: PaymentsSettings;
  try {
    settings = await settingsOf(context);
    // A provider not set up sends nothing: refused before anything is sent.
    assertProviderAvailable(settings, stored.provider);
  } catch (error) {
    throw new ActionApplyError(error instanceof Error ? error.message : String(error));
  }
  await withProvider(context, stored.provider, (provider) =>
    ACTIONS[stored.kind].send(provider, stored.input as never),
  );
}

// =======================================================================================
// The session.

/**
 * Whether the session's approval queue is the host's own orders call (`callAsHost`, purpose
 * `orders`). Asked of the queue the host opened the session with; never the caller's to say.
 */
async function isHostOrdersQueue(queue: ApprovalQueue): Promise<boolean> {
  try {
    return (await queue.isHostOrders()) === true;
  } catch {
    return false;
  }
}

/**
 * A plan change, a pause and its end are asked only by the host (stage 32b review), as the portal
 * is: the host writes the change it asks for before asking, and follows it from verified reads, so
 * one asked another way (Code Mode, an extension's tool, MCP, the assistant) would be a change the
 * host never asked for. Cancel and resume stay open to a session that waits for a person.
 */
async function requireHostQueue(queue: ApprovalQueue): Promise<void> {
  if (!(await isHostOrdersQueue(queue))) {
    throw new Error(
      "Plan changes and pauses are asked only by the host, through its own subscription operations.",
    );
  }
}

/**
 * Closing a payment, and the card a payer has saved, are the host's own only (stage 171, ADR 2311):
 * the host has established whose card it is and that its owner pressed Pay on the price shown.
 */
async function requireHostPaymentQueue(queue: ApprovalQueue): Promise<void> {
  if (!(await isHostOrdersQueue(queue))) {
    throw new Error(
      "Saved cards, and what became of a payment, are asked only by the host, through its own operations.",
    );
  }
}

/** Card readers are the host's own call only (stage 50, ADR 0774). */
async function requireHostReaderQueue(queue: ApprovalQueue): Promise<void> {
  if (!(await isHostOrdersQueue(queue))) {
    throw new Error(
      "Card readers and the payments on them are asked only by the host, through its own operations.",
    );
  }
}

/** Payouts are the host's own read only (stage 52 step 4, ADR 0793). */
async function requireHostPayoutsQueue(queue: ApprovalQueue): Promise<void> {
  if (!(await isHostOrdersQueue(queue))) {
    throw new Error("Payouts are read only by the host, for its finance reports.");
  }
}

/** A provider's payout read, its failure answered as `{ failed }` rather than thrown. */
async function payoutRead<T>(read: () => Promise<T>): Promise<T | PaymentsPayoutsFailed> {
  try {
    return await read();
  } catch (error) {
    return { failed: (error instanceof Error ? error.message : String(error)).slice(0, 300) };
  }
}

function observe(
  queue: ApprovalQueue,
  description: {
    title: string;
    description: string;
    fields?: { label: string; kind: "inline"; value: string }[];
  },
): Promise<void> {
  // biome-ignore lint/suspicious/noExplicitAny: the queue's observation takes the gatekeeper's own description (title, prose, fields), as the vendored interface typed it.
  return queue.authorizeObservation(description as any);
}

function sanitizeTitle(text: string): string {
  return text.replace(/[\r\n]+/g, " ").slice(0, 200);
}

function paymentsSession(context: SessionContext): Session {
  const providerName = providerFromUrl(context.resource.url);
  const queue = context.queue;
  const title = PROVIDER_TITLES[providerName];
  // A session is one call: its settings are read once.
  let settings: Promise<PaymentsSettings> | undefined;
  const settingsNow = () => {
    settings ??= settingsOf(context);
    return settings;
  };
  const use = <T>(work: (provider: PaymentProvider) => Promise<T>) =>
    withProvider(context, providerName, work, settingsNow());
  /** Refused now, not at apply, when the provider is not set up at all. */
  const ready = async () => assertProviderAvailable(await settingsNow(), providerName);
  const change = async (kind: ActionName, input: unknown) => {
    await ready();
    const id = await submit(context, kind, { kind, provider: providerName, input } as StoredAction);
    return { status: (await wasApplied(context, id)) ? "sent" : "pending", id };
  };
  /** The input with the gatekeeper's own page as the way back, when it is paid from an app. */
  const returning = async <T extends { returnUrl: string }>(input: T): Promise<T> =>
    input.returnUrl === RETURN_TO_APP
      ? { ...input, returnUrl: backToAppUrl(await settingsNow()) }
      : input;
  /** The fake provider's own Pay and schedule, for the host's pretend payments (the demo's). */
  const pretend = async () => {
    const settings = await settingsNow();
    return providerName === "fake" && fakeEnabled(settings) ? merchantOf(context, settings) : null;
  };

  const session = {
    /** The provider; resource configuration, not provider data, so no observation. */
    async provider() {
      return providerName;
    },

    async createCheckout(input: unknown) {
      const parsed = parseCheckoutInput(input);
      await ready();
      const amount = formatMinor(parsed.amount, parsed.currency);
      await observe(queue, {
        title: sanitizeTitle(`Open a checkout of ${amount} for order ${parsed.orderId}`),
        description:
          `Opened ${title}'s hosted payment page for ${amount}. ` +
          "No money moves until the customer pays on that page." +
          (parsed.customerEmail ? " The customer's email is prefilled." : ""),
        fields: [
          { label: "Order", kind: "inline", value: parsed.orderId },
          { label: "Amount", kind: "inline", value: `${amount} (${parsed.amount} minor units)` },
          ...(parsed.tax
            ? [
                {
                  label: "Tax",
                  kind: "inline" as const,
                  value: `Calculated by the provider inside the amount, on ${parsed.tax.lines.length} line(s)`,
                },
              ]
            : []),
        ],
      });
      const going = await returning(parsed);
      const checkout = await use((p) => p.createCheckout(going));
      return {
        provider: providerName,
        ref: checkout.ref,
        url: checkout.url,
        expiresAt: checkout.expiresAt,
      };
    },

    async getPayment(ref: unknown) {
      const checked = assertProviderRef(ref);
      await ready();
      await observe(queue, {
        title: "Read a checkout",
        description: `Read checkout \`${checked}\` from ${title}.`,
      });
      return use((p) => p.getPayment(checked));
    },

    // --- One payment's end, and saved cards (stage 171, ADR 2311): the host's own call only. ---

    async readCheckout(ref: unknown) {
      const checked = assertProviderRef(ref);
      await requireHostPaymentQueue(queue);
      await ready();
      await observe(queue, {
        title: "Read whether a payment was made",
        description: `Read whether payment \`${checked}\` on ${title} is open, made or closed.`,
      });
      return { ref: checked, status: await use((p) => p.readCheckout(checked)) };
    },

    async expireCheckout(ref: unknown) {
      const checked = assertProviderRef(ref);
      await requireHostPaymentQueue(queue);
      await ready();
      await observe(queue, {
        title: "Close a payment page",
        description: `Closed payment \`${checked}\` on ${title}: the time to pay ran out. No money moved.`,
      });
      return { ref: checked, status: await use((p) => p.expireCheckout(checked)) };
    },

    async savedCard(input: unknown) {
      const parsed = parseSavedCardOwner(input);
      await requireHostPaymentQueue(queue);
      await ready();
      await observe(queue, {
        title: "Read a saved card",
        description: `Read the brand and last four digits of the card customer \`${parsed.customerRef}\` has saved with ${title}.`,
      });
      return use((p) => p.savedCard(parsed));
    },

    async prepareSavedCard(input: unknown) {
      const parsed = parseSavedCardInput(input);
      await requireHostPaymentQueue(queue);
      await ready();
      const amount = formatMinor(parsed.amount, parsed.currency);
      await observe(queue, {
        title: sanitizeTitle(`Prepare ${amount} on a saved card for order ${parsed.orderId}`),
        description: `Prepared a payment of ${amount} on the payer's saved card with ${title}. No money has moved.`,
        fields: [
          { label: "Order", kind: "inline", value: parsed.orderId },
          { label: "Amount", kind: "inline", value: `${amount} (${parsed.amount} minor units)` },
        ],
      });
      return use((p) => p.prepareSavedCard(parsed));
    },

    async chargeSavedCard(ref: unknown) {
      const checked = assertProviderRef(ref);
      await requireHostPaymentQueue(queue);
      await ready();
      await observe(queue, {
        title: "Charge a saved card",
        description: `Charged payment \`${checked}\` on ${title} to the payer's saved card, as they asked.`,
      });
      return { ref: checked, status: await use((p) => p.chargeSavedCard(checked)) };
    },

    async refund(input: unknown) {
      return change("refund", parseRefundInput(input));
    },

    async createSubscriptionCheckout(input: unknown) {
      const parsed = parseSubscriptionCheckoutInput(input);
      await ready();
      const amount = formatMinor(parsed.amount, parsed.currency);
      await observe(queue, {
        title: sanitizeTitle(`Open a subscription checkout of ${amount} every ${every(parsed)}`),
        description:
          `Opened ${title}'s hosted page to start subscription ` +
          `${parsed.subscriptionId} at ${amount} every ${every(parsed)}. Nothing is charged ` +
          "until the payer submits that page, and then only on the provider's own schedule." +
          (parsed.trialDays || parsed.trialEnd
            ? " The first period is free; the card is taken."
            : ""),
        fields: [
          { label: "Subscription", kind: "inline", value: parsed.subscriptionId },
          { label: "Price", kind: "inline", value: `${amount} (${parsed.amount} minor units)` },
          ...(parsed.firstPart
            ? [
                {
                  label: "Paid at the start",
                  kind: "inline" as const,
                  value: `${formatMinor(parsed.firstPart.amount, parsed.currency)} until ${parsed.firstPart.until}`,
                },
              ]
            : []),
          ...(parsed.fees ?? []).map((fee) => ({
            label: "Charged once at the start",
            kind: "inline" as const,
            value: `${formatMinor(fee.amount, parsed.currency)} ${fee.description}`,
          })),
          ...(parsed.trialEnd
            ? [{ label: "Free until", kind: "inline" as const, value: parsed.trialEnd }]
            : parsed.trialDays
              ? [{ label: "Trial", kind: "inline" as const, value: `${parsed.trialDays} days` }]
              : []),
          ...(parsed.tax
            ? [
                {
                  label: "Tax",
                  kind: "inline" as const,
                  value: "Calculated by the provider inside the price",
                },
              ]
            : []),
        ],
      });
      const going = await returning(parsed);
      const checkout = await use((p) => p.createSubscriptionCheckout(going));
      return {
        provider: providerName,
        ref: checkout.ref,
        url: checkout.url,
        // Only a moment the host can read: a malformed one is reported as none, never passed on.
        expiresAt: validInstant(checkout.expiresAt),
      };
    },

    async getSubscriptionCheckout(ref: unknown) {
      const checked = assertProviderRef(ref);
      await ready();
      await observe(queue, {
        title: "Read a subscription checkout",
        description: `Read whether subscription checkout \`${checked}\` on ${title} is open, completed or expired.`,
      });
      return { ref: checked, status: await use((p) => p.getSubscriptionCheckout(checked)) };
    },

    async expireSubscriptionCheckout(ref: unknown) {
      const checked = assertProviderRef(ref);
      // Only the host, for the page it opened itself: anyone else could close a member's page.
      if (!(await isHostOrdersQueue(queue))) {
        throw new Error("A subscription checkout is closed only by the host, which opened it.");
      }
      await ready();
      await observe(queue, {
        title: "Close a subscription checkout",
        description: `Closed the open page of subscription checkout \`${checked}\` on ${title}: another price was chosen. No money moved.`,
      });
      return { ref: checked, status: await use((p) => p.expireSubscriptionCheckout(checked)) };
    },

    async getSubscription(ref: unknown) {
      const checked = assertProviderRef(ref);
      await ready();
      await observe(queue, {
        title: "Read a subscription",
        description: `Read subscription \`${checked}\` from ${title}.`,
      });
      return use((p) => p.getSubscription(checked));
    },

    async cancelSubscription(input: unknown) {
      return change("cancel", parseCancelSubscriptionInput(input));
    },

    async resumeSubscription(input: unknown) {
      return change("resume", parseResumeSubscriptionInput(input));
    },

    async changeSubscription(input: unknown) {
      const parsed = parseChangeSubscriptionInput(input);
      await requireHostQueue(queue);
      return change("change", parsed);
    },

    async pauseSubscription(input: unknown) {
      const parsed = parsePauseSubscriptionInput(input);
      await requireHostQueue(queue);
      return change("pause", parsed);
    },

    async unpauseSubscription(input: unknown) {
      const parsed = parseUnpauseSubscriptionInput(input);
      await requireHostQueue(queue);
      return change("unpause", parsed);
    },

    async addCharge(input: unknown) {
      const parsed = parseAddChargeInput(input);
      await requireHostQueue(queue);
      await ready();
      const amount = formatMinor(parsed.amount, parsed.currency);
      await observe(queue, {
        title: sanitizeTitle(
          parsed.off
            ? `Take ${amount} off a subscription's next payment`
            : `Add ${amount} to a subscription's next payment`,
        ),
        description:
          `${parsed.off ? `Take ${amount} off` : `Put ${amount} on`} the next payment of subscription \`${parsed.subscriptionRef}\` on ` +
          `${title}. Nothing is charged until that payment is made, and it can be taken off until then.`,
        fields: [
          { label: "Charge", kind: "inline", value: parsed.chargeId },
          { label: "Amount", kind: "inline", value: `${amount} (${parsed.amount} minor units)` },
          { label: "For", kind: "inline", value: parsed.description },
        ],
      });
      return use((p) => p.addCharge(parsed));
    },

    async removeCharge(input: unknown) {
      const parsed = parseRemoveChargeInput(input);
      await requireHostQueue(queue);
      await ready();
      await observe(queue, {
        title: "Take a charge off a subscription's next payment",
        description: `Took charge \`${parsed.chargeId}\` off the next payment on ${title}. No money moved.`,
      });
      return use((p) => p.removeCharge(parsed));
    },

    /**
     * The host's pretend payment (the demo's): pays one of the fake provider's checkouts as its
     * page's Pay does, and delivers what the provider sends. Refused unless the host asks and the
     * provider is the fake one, on.
     */
    async payPretendCheckout(ref: unknown) {
      await requireHostQueue(queue);
      const merchant = await pretend();
      if (!merchant) throw new Error("Only the fake provider's checkouts are paid by the host.");
      const checked = assertProviderRef(ref);
      // A pretend checkout is paid as from Australia when the provider asks where.
      const paid = await payFakeCheckout(merchant, checked, null);
      if (paid === "needs_address") {
        return {
          paid: typeof (await payFakeCheckout(merchant, checked, "AU")) === "object",
        };
      }
      return { paid: typeof paid === "object" };
    },

    /**
     * Moves one of the fake provider's subscriptions on by a step (renew, a failed charge, a retry
     * that fails or recovers, the provider giving up), and delivers its events. The host's only,
     * on the fake provider only.
     */
    async stepPretendSubscription(ref: unknown, step: unknown) {
      await requireHostQueue(queue);
      const merchant = await pretend();
      if (!merchant) {
        throw new Error("Only the fake provider's subscriptions are stepped by the host.");
      }
      if (!(PRETEND_STEPS as readonly unknown[]).includes(step)) {
        throw new Error(`A pretend subscription's step is one of ${PRETEND_STEPS.join(", ")}`);
      }
      return {
        ok: await stepFakeSubscription(
          merchant,
          assertProviderRef(ref),
          step as PretendSubscriptionStep,
        ),
      };
    },

    async voidPendingUpdate(input: unknown) {
      const parsed = parseVoidUpdateInput(input);
      await requireHostQueue(queue);
      return change("void_update", parsed);
    },

    async openPortal(input: unknown) {
      const parsed = parsePortalInput(input);
      // A portal address shows a customer's invoices and lets their card and email be changed: it
      // is opened only by the host, for the signed-in payer's own customer, which the host's
      // operation has established (ADR 0485).
      if (!(await isHostOrdersQueue(queue))) {
        throw new Error(
          "The billing portal is opened only by the host, for a signed-in customer's own billing.",
        );
      }
      await ready();
      await observe(queue, {
        title: "Open the customer portal",
        description:
          `Opened ${title}'s customer portal for customer ` +
          `\`${parsed.customerRef}\`: the card, billing details and past invoices only.`,
      });
      return use((p) => p.openPortal(parsed));
    },

    async updateCustomerEmail(input: unknown) {
      const parsed = parseCustomerEmailInput(input);
      // A customer's billing email decides where the provider sends their receipts: only the host
      // asks, for a member who proved the address (ADR 0712).
      if (!(await isHostOrdersQueue(queue))) {
        throw new Error(
          "A customer's email is changed only by the host, after the customer proved the address.",
        );
      }
      return change("customer_email", parsed);
    },

    // --- Card readers (stage 50, ADR 0774): the host's own call only. ----------------------

    async registerReader(input: unknown) {
      const parsed = parseRegisterReaderInput(input);
      await requireHostReaderQueue(queue);
      return change("register_reader", parsed);
    },

    async removeReader(input: unknown) {
      const parsed = parseRemoveReaderInput(input);
      await requireHostReaderQueue(queue);
      return change("remove_reader", parsed);
    },

    async listReaders() {
      await requireHostReaderQueue(queue);
      await ready();
      await observe(queue, {
        title: "List card readers",
        description: `Read the card readers registered to the ${title} account.`,
      });
      return use((p) => p.listReaders());
    },

    // --- Payouts (stage 52 step 4, ADR 0793): read only, the host's own call only. ---------

    async listPayouts(input: unknown) {
      const parsed = parseListPayoutsInput(input);
      await requireHostPayoutsQueue(queue);
      await ready();
      await observe(queue, {
        title: "Read payouts",
        description: `Read the payouts ${title} sent to the bank arriving from ${parsed.since}: amounts, dates and status, never the bank account.`,
      });
      return payoutRead(() => use((p) => p.listPayouts(parsed)));
    },

    async payoutLines(input: unknown) {
      const parsed = parsePayoutLinesInput(input);
      await requireHostPayoutsQueue(queue);
      await ready();
      await observe(queue, {
        title: "Read a payout's lines",
        description: `Read what payout \`${parsed.payoutRef}\` on ${title} settled: its payments, refunds, disputes, adjustments and fees, by reference.`,
      });
      return payoutRead(() => use((p) => p.payoutLines(parsed)));
    },

    async presentPayment(input: unknown) {
      const parsed = parsePresentInput(input);
      await requireHostReaderQueue(queue);
      await ready();
      const amount = formatMinor(parsed.amount, parsed.currency);
      await observe(queue, {
        title: sanitizeTitle(`Put ${amount} for order ${parsed.orderId} on a card reader`),
        description:
          `Handed a payment of ${amount} to reader \`${parsed.readerRef}\` on ` +
          `${title}. No money moves until the buyer's card does.`,
        fields: [
          { label: "Order", kind: "inline", value: parsed.orderId },
          { label: "Amount", kind: "inline", value: `${amount} (${parsed.amount} minor units)` },
          { label: "Reader", kind: "inline", value: parsed.readerRef },
        ],
      });
      const presented = await use((p) => p.presentPayment(parsed));
      return { provider: providerName, ...presented };
    },

    async cancelPresented(readerRef: unknown) {
      const checked = assertReaderRef(readerRef);
      await requireHostReaderQueue(queue);
      await ready();
      await observe(queue, {
        title: "Clear a card reader",
        description: `Cleared the payment on reader \`${checked}\` on ${title}; it stays unpaid.`,
      });
      await use((p) => p.cancelPresented(checked));
    },

    /**
     * Kept for agents written to it: a bound payment account already delivers every verified
     * event to the host (deliver.ts), so there is no hook to bind.
     */
    async subscribe() {},
  };
  return session as unknown as Session;
}

// =======================================================================================
// The gatekeeper.

export const paymentsGatekeeper: Gatekeeper = {
  vendor: "payments",

  describe() {
    return { displayName: "Payments", autoProvisionsAccount: true };
  },

  types() {
    return TYPES_CODE;
  },

  async provision() {
    // Nothing to make: a provider is bound as a resource; its keys are the configurator's.
  },

  async describeAccount() {
    return { label: "Payments" };
  },

  async revoke(account) {
    await account.secrets.delete(STRIPE_SECRET_KEY);
    await account.secrets.delete(STRIPE_WEBHOOK_SECRET);
    await account.account.delete(STRIPE_ACCOUNT_KEY);
  },

  async supportedResources() {
    return [
      {
        urlPattern: MERCHANT_URL_PATTERN,
        title: "Payment account",
        description:
          "Take payments on the provider's own hosted page and refund them. Every refund waits for " +
          "approval; card details never reach the CRM.",
        grantable: true,
      },
    ];
  },

  async bind(account, url) {
    const provider = providerFromUrl(url);
    assertProviderAvailable(await settingsOf(account), provider);
    return {
      url: merchantUrl(provider),
      pattern: MERCHANT_URL_PATTERN,
      title: `Payments with ${PROVIDER_TITLES[provider]}`,
      tsType: "PaymentsSession",
      bindingName: "PAYMENTS",
      hookTsType: "PaymentsEventHook",
    };
  },

  configureReads: ["providers", "resourceUrl"],

  /**
   * The configurator (Settings, Integrations): the providers this deployment has, a provider's
   * resource URL, and the only way to set the business's Stripe keys, which are sealed and never
   * returned.
   */
  async configure(account, pattern, method, args) {
    if (pattern !== MERCHANT_URL_PATTERN) {
      throw new Error(`Unsupported resource type: ${String(pattern).slice(0, 200)}`);
    }
    if (method === "providers") {
      const settings = await settingsOf(account);
      return PROVIDER_NAMES.map((name) => ({
        name,
        title: PROVIDER_TITLES[name],
        available: unavailableReason(settings, name) === undefined,
      }));
    }
    if (method === "resourceUrl") return merchantUrl(assertProviderName(args[0]));
    if (method === "setStripeKeys") {
      const input = (args[0] ?? {}) as Record<string, unknown>;
      const secretKey = input.secretKey;
      const webhookSecret = input.webhookSecret;
      const connected = input.account;
      if (
        typeof secretKey !== "string" ||
        !/^(sk|rk)_(test|live)_[A-Za-z0-9]{8,200}$/.test(secretKey)
      ) {
        throw new TypeError("secretKey must be a Stripe secret or restricted key (sk_… or rk_…)");
      }
      if (
        webhookSecret !== undefined &&
        (typeof webhookSecret !== "string" || !/^whsec_[A-Za-z0-9]{8,200}$/.test(webhookSecret))
      ) {
        throw new TypeError("webhookSecret must be a Stripe signing secret (whsec_…)");
      }
      if (
        connected !== undefined &&
        connected !== "" &&
        (typeof connected !== "string" || !/^acct_[A-Za-z0-9]{1,100}$/.test(connected))
      ) {
        throw new TypeError("account must be a Stripe connected account id (acct_…)");
      }
      await account.secrets.put(STRIPE_SECRET_KEY, secretKey);
      if (typeof webhookSecret === "string") {
        await account.secrets.put(STRIPE_WEBHOOK_SECRET, webhookSecret);
      }
      if (typeof connected === "string" && connected !== "") {
        await account.account.put(STRIPE_ACCOUNT_KEY, connected);
      } else if (connected === "") {
        await account.account.delete(STRIPE_ACCOUNT_KEY);
      }
      return { ok: true, webhookUrl: `${account.baseUrl}/in/stripe` };
    }
    throw new Error("Not a configurator method");
  },

  session: paymentsSession,

  /**
   * Applies an approved action, once. A failure is thrown with what came of it in front of its
   * message (`[apply-outcome:<outcome>] `): `refused` (nothing changed), `unknown` (it may have),
   * `retryable` (the action is pending again, nothing was sent).
   */
  async apply(context, action) {
    const entry = await context.journal.get<JournalBody>(action);
    if (!entry) throw taggedApplyError(new Error(`Unknown pending action: ${action}`));
    if (entry.status === "applied") return;
    const body = entry.body;
    if (body.failed) {
      throw taggedApplyError(
        body.failed.outcome === "refused"
          ? new ActionApplyError(body.failed.message)
          : new ActionOutcomeUnknownError(body.failed.message),
      );
    }
    if (entry.status === "rejected") {
      throw taggedApplyError(new ActionApplyError(`Action ${action} is no longer pending.`));
    }
    if (body.claimed) {
      // Claimed by a call that never finished: the provider may have acted.
      await context.journal.set(action, "rejected", {
        ...body,
        claimed: false,
        failed: { outcome: "unknown", message: UNKNOWN_OUTCOME },
      });
      throw taggedApplyError(new ActionOutcomeUnknownError(UNKNOWN_OUTCOME));
    }
    // A crash between the provider call and recording it must not send it twice.
    await context.journal.set(action, "pending", { ...body, claimed: true });
    try {
      await send(context, body);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (error instanceof ActionApplyError || error instanceof ActionOutcomeUnknownError) {
        await context.journal.set(action, "rejected", {
          ...body,
          claimed: false,
          failed: {
            outcome: error instanceof ActionApplyError ? "refused" : "unknown",
            message,
          },
        });
      } else {
        await context.journal.set(action, "pending", { ...body, claimed: false });
      }
      throw taggedApplyError(error);
    }
    await context.journal.set(action, "applied", { ...body, claimed: false });
  },

  /** Drops a rejected action; nothing is sent. */
  async reject(context, action) {
    const entry = await context.journal.get<JournalBody>(action);
    if (!entry) return undefined;
    if (entry.status === "applied") throw new Error(`Action ${action} is no longer pending.`);
    if (entry.status === "pending") await context.journal.set(action, "rejected");
    return undefined;
  },

  async inbound(context, request) {
    const vars = processVars(context.vars);
    const base = {
      BASE_URL: context.baseUrl,
      PAYMENTS_FAKE_PROVIDER: vars.PAYMENTS_FAKE_PROVIDER,
      PAYMENTS_FAKE_WEBHOOK_SECRET: vars.PAYMENTS_FAKE_WEBHOOK_SECRET,
    } satisfies PaymentsSettings;
    return handleRequest(request, {
      settings: base,
      async merchant(provider) {
        const resource = await context.resourceByUrl(merchantUrl(provider));
        return resource ? merchantOf(resource, await settingsOf(resource)) : null;
      },
    });
  },
};

/**
 * What a test does to the fake provider's payouts and books (stage 52 step 4, ADR 0793), as the
 * provider would: the books of the fake resource bound in `db`'s schema. Tests and development
 * only; never a route, and no operation reaches it.
 */
export async function fakePaymentsLedger(db: CrmDb): Promise<FakeLedger> {
  const row = await db.query
    .selectFrom("core_connection_state")
    .select(["connection_id", "key"])
    .where("part", "=", "resource")
    .where(sql<boolean>`value ->> 'url' = ${merchantUrl("fake")}`)
    .executeTakeFirst();
  if (!row) throw new Error("No payments connection has the fake provider bound");
  return ledgerAt(row.connection_id, row.key, stateStore(db, row.connection_id, `r:${row.key}`));
}
