// The payments gatekeeper's actions (stage 73 step 4): what each one is, what the approver reads
// of it, and the provider call that applies it. Every one waits for a person, or is the host's own
// call applied at once (ADR 0429, 0485, 0530, 0531, 0712, 0774): none is auto-approvable. The
// descriptions are the payments Worker's, unchanged.
import {
  buildDescription,
  type RenderedDescription,
  sanitizeTitle,
} from "../../../../../packages/gatekeeper-payments/src/description.ts";
import { formatMinor } from "../../../../../packages/gatekeeper-payments/src/money.ts";
import {
  type PaymentProvider,
  PROVIDER_TITLES,
} from "../../../../../packages/gatekeeper-payments/src/provider.ts";
import type {
  PaymentsCancelSubscriptionInput,
  PaymentsChangeSubscriptionInput,
  PaymentsCustomerEmailInput,
  PaymentsPauseSubscriptionInput,
  PaymentsProviderName,
  PaymentsRefundInput,
  PaymentsRegisterReaderInput,
  PaymentsRemoveReaderInput,
  PaymentsResumeSubscriptionInput,
  PaymentsUnpauseSubscriptionInput,
  PaymentsVoidUpdateInput,
} from "../../../../../packages/gatekeeper-payments/src/types.js";

/** An action's kind, as the approval queue groups and names it. */
type ActionKind = { tag: string; label: string };

/** What the journal stores for one refund: the provider at submit time and the validated input. */
type StoredRefund = { provider: PaymentsProviderName; input: PaymentsRefundInput };
/** A subscription change (ADR 0485): the provider at submit time and the validated input. */
type StoredCancel = { provider: PaymentsProviderName; input: PaymentsCancelSubscriptionInput };
type StoredResume = { provider: PaymentsProviderName; input: PaymentsResumeSubscriptionInput };
/** A plan change, a pause and its end (stage 32b, ADRs 0530 and 0531). */
type StoredChange = { provider: PaymentsProviderName; input: PaymentsChangeSubscriptionInput };
type StoredPause = { provider: PaymentsProviderName; input: PaymentsPauseSubscriptionInput };
type StoredUnpause = { provider: PaymentsProviderName; input: PaymentsUnpauseSubscriptionInput };
type StoredVoid = { provider: PaymentsProviderName; input: PaymentsVoidUpdateInput };
/** A customer's new email, after a member proved it (stage 48, ADR 0712). */
type StoredEmail = { provider: PaymentsProviderName; input: PaymentsCustomerEmailInput };
/** A reader's registration and removal (stage 50, ADR 0774). */
type StoredRegisterReader = { provider: PaymentsProviderName; input: PaymentsRegisterReaderInput };
type StoredRemoveReader = { provider: PaymentsProviderName; input: PaymentsRemoveReaderInput };
type Actions = {
  register_reader: StoredRegisterReader;
  remove_reader: StoredRemoveReader;
  refund: StoredRefund;
  cancel: StoredCancel;
  resume: StoredResume;
  change: StoredChange;
  pause: StoredPause;
  unpause: StoredUnpause;
  void_update: StoredVoid;
  customer_email: StoredEmail;
};

const REFUND_KIND: ActionKind = { tag: "payments.refund", label: "Refund a payment" };
const CANCEL_KIND: ActionKind = {
  tag: "payments.subscription.cancel",
  label: "Cancel a subscription",
};
const RESUME_KIND: ActionKind = {
  tag: "payments.subscription.resume",
  label: "Keep a subscription going",
};
const CHANGE_KIND: ActionKind = {
  tag: "payments.subscription.change",
  label: "Change a subscription's plan",
};
const PAUSE_KIND: ActionKind = {
  tag: "payments.subscription.pause",
  label: "Pause a subscription",
};
const VOID_UPDATE_KIND: ActionKind = {
  tag: "payments.subscription.void_update",
  label: "Withdraw a subscription's upgrade",
};
const REGISTER_READER_KIND: ActionKind = {
  tag: "payments.reader.register",
  label: "Register a card reader",
};
const REMOVE_READER_KIND: ActionKind = {
  tag: "payments.reader.remove",
  label: "Remove a card reader",
};
const UNPAUSE_KIND: ActionKind = {
  tag: "payments.subscription.unpause",
  label: "End a subscription's pause",
};
const CUSTOMER_EMAIL_KIND: ActionKind = {
  tag: "payments.customer.email",
  label: "Change a customer's email",
};

function describeCancel(change: StoredCancel) {
  const { input } = change;
  const when =
    input.when === "now"
      ? "at once, with nothing refunded for the rest of the period"
      : input.when === "at"
        ? `on ${input.at?.slice(0, 10)}, charged as usual until then and by the time left in its last period`
        : "when its current paid period ends";
  const builder = buildDescription(
    `Ends subscription ${input.subscriptionId} through ${PROVIDER_TITLES[change.provider]} ${when}. ` +
      "No money moves now; the provider stops charging the card then.",
  )
    .inline("Provider", PROVIDER_TITLES[change.provider])
    .inline("Subscription", input.subscriptionId)
    .inline("Provider's reference", input.subscriptionRef)
    .inline(
      "When",
      input.when === "now" ? "Now" : input.when === "at" ? (input.at ?? "") : "At the period's end",
    )
    .verbatim("Reason", input.reason);
  return {
    title: sanitizeTitle(`Cancel subscription ${input.subscriptionId}`),
    ...builder.finish(),
    implementsRevert: false,
  };
}

function describeResume(change: StoredResume) {
  const { input } = change;
  const builder = buildDescription(
    `Keeps subscription ${input.subscriptionId} going through ${PROVIDER_TITLES[change.provider]}: ` +
      (input.dated
        ? "takes its end date away, so the card is charged as before. When its last period was cut " +
          "short, the rest of that period is charged now."
        : "undoes its cancellation at the period's end, so the card is charged for the next period."),
  )
    .inline("Provider", PROVIDER_TITLES[change.provider])
    .inline("Subscription", input.subscriptionId)
    .inline("Provider's reference", input.subscriptionRef);
  return {
    title: sanitizeTitle(`Keep subscription ${input.subscriptionId} going`),
    ...builder.finish(),
    implementsRevert: false,
  };
}

/** How often, in words: "week", "2 weeks". */
export function every(price: { interval: string; intervalCount?: number }): string {
  const count = price.intervalCount ?? 1;
  return count === 1 ? price.interval : `${count} ${price.interval}s`;
}

function describeChange(change: StoredChange) {
  const { input } = change;
  const amount = formatMinor(input.amount, input.currency);
  const when =
    input.when === "now"
      ? `now: the rest of the current period is charged at once, prorated, and the change applies only once that is paid`
      : input.startsAt
        ? `first charged on ${input.startsAt}: nothing is prorated or refunded`
        : "from the next period: nothing is prorated or refunded";
  const builder = buildDescription(
    `Changes subscription ${input.subscriptionId} through ${PROVIDER_TITLES[change.provider]} to ` +
      `${amount} every ${every(input)}, ${when}. Money moves on the payer's card.`,
  )
    .inline("Provider", PROVIDER_TITLES[change.provider])
    .inline("Subscription", input.subscriptionId)
    .inline("Provider's reference", input.subscriptionRef)
    .verbatim("New plan", input.description)
    .inline("New price", `${amount} (${input.amount} minor units) every ${every(input)}`)
    .inline(
      "When",
      input.when === "now" ? "Now, prorated" : (input.startsAt ?? "From the next period"),
    )
    .verbatim("Reason", input.reason);
  return {
    title: sanitizeTitle(`Change subscription ${input.subscriptionId} to ${amount}`),
    ...builder.finish(),
    implementsRevert: false,
  };
}

function describePause(change: StoredPause) {
  const { input } = change;
  const builder = buildDescription(
    `Pauses subscription ${input.subscriptionId} through ${PROVIDER_TITLES[change.provider]} ` +
      `from ${input.from ?? "now"} until ${input.until}: nothing is charged and nothing is given ` +
      "while it is paused; the provider resumes it then and charges a new period.",
  )
    .inline("Provider", PROVIDER_TITLES[change.provider])
    .inline("Subscription", input.subscriptionId)
    .inline("Provider's reference", input.subscriptionRef)
    .inline("From", input.from ?? "Now")
    .inline("Until", input.until)
    .verbatim("Reason", input.reason);
  return {
    title: sanitizeTitle(`Pause subscription ${input.subscriptionId}`),
    ...builder.finish(),
    implementsRevert: false,
  };
}

function describeUnpause(change: StoredUnpause) {
  const { input } = change;
  const builder = buildDescription(
    input.until
      ? `Moves the end of the pause of subscription ${input.subscriptionId} through ` +
          `${PROVIDER_TITLES[change.provider]}: it stays paused, with nothing charged, until the ` +
          "moment below, when the provider charges a new period."
      : `Ends the pause of subscription ${input.subscriptionId} through ` +
          `${PROVIDER_TITLES[change.provider]} now (or withdraws one not yet started): the provider ` +
          "charges a new period from today.",
  )
    .inline("Provider", PROVIDER_TITLES[change.provider])
    .inline("Subscription", input.subscriptionId)
    .inline("Provider's reference", input.subscriptionRef)
    .inline("Ends", input.until ?? "now")
    .verbatim("Reason", input.reason);
  return {
    title: sanitizeTitle(
      `${input.until ? "Move the end of" : "End"} the pause of subscription ${input.subscriptionId}`,
    ),
    ...builder.finish(),
    implementsRevert: false,
  };
}

function describeVoid(change: StoredVoid) {
  const { input } = change;
  const builder = buildDescription(
    `Withdraws the upgrade of subscription ${input.subscriptionId} through ` +
      `${PROVIDER_TITLES[change.provider]}: voids the open invoice its pending update made, so it ` +
      "can no longer be paid and the subscription stays on its plan.",
  )
    .inline("Provider", PROVIDER_TITLES[change.provider])
    .inline("Subscription", input.subscriptionId)
    .inline("Provider's reference", input.subscriptionRef)
    .verbatim("Reason", input.reason);
  return {
    title: sanitizeTitle(`Withdraw the upgrade of subscription ${input.subscriptionId}`),
    ...builder.finish(),
    implementsRevert: false,
  };
}

function describeEmail(change: StoredEmail) {
  const { input } = change;
  const builder = buildDescription(
    `Gives customer ${input.customerRef} at ${PROVIDER_TITLES[change.provider]} a new email ` +
      "address, the one the customer proved by a code when they changed their sign-in address. " +
      "The provider sends its receipts and its own emails there from now on. No money moves.",
  )
    .inline("Provider", PROVIDER_TITLES[change.provider])
    .inline("Provider's customer", input.customerRef)
    .inline("Address change", input.changeId)
    .verbatim("New email", input.email);
  return {
    title: sanitizeTitle(`Change the email of customer ${input.customerRef}`),
    ...builder.finish(),
    implementsRevert: false,
  };
}

/**
 * The approver's view of a reader's registration: which device, at which address. The pairing code
 * is not shown: it is the admin's to type, and single-use.
 */
function describeRegisterReader(change: StoredRegisterReader) {
  const { input } = change;
  const { address } = input;
  const where = [address.line1, address.city, address.region, address.postcode, address.country]
    .filter((part) => part !== undefined)
    .join(", ");
  const builder = buildDescription(
    `Registers a card reader to the business's ${PROVIDER_TITLES[change.provider]} account at ` +
      "the address below. It moves no money, but once registered the reader can take card " +
      "payments that the host puts on it.",
  )
    .inline("Provider", PROVIDER_TITLES[change.provider])
    .inline("Reader", input.readerId)
    .verbatim("Label", input.label)
    .verbatim("Location", input.locationName)
    .verbatim("Address", where);
  return {
    title: sanitizeTitle(`Register card reader ${input.label}`),
    ...builder.finish(),
    implementsRevert: false,
  };
}

function describeRemoveReader(change: StoredRemoveReader) {
  const { input } = change;
  const builder = buildDescription(
    `Removes card reader ${input.readerId} from the business's ` +
      `${PROVIDER_TITLES[change.provider]} account. It can take no payment after this, and is ` +
      "registered again with a new code.",
  )
    .inline("Provider", PROVIDER_TITLES[change.provider])
    .inline("Reader", input.readerId)
    .inline("Provider's reference", input.readerRef)
    .verbatim("Reason", input.reason);
  return {
    title: sanitizeTitle(`Remove card reader ${input.readerId}`),
    ...builder.finish(),
    implementsRevert: false,
  };
}

/** The approver's view of one refund: how much, to which payment, on which order, and why. */
function describeRefund(refund: StoredRefund) {
  const { input } = refund;
  const amount = formatMinor(input.amount, input.currency);
  const builder = buildDescription(
    `Refunds ${amount} to the customer through ${PROVIDER_TITLES[refund.provider]}, back to ` +
      "the payment named below. Money leaves the organisation's account once this is applied.",
  )
    .inline("Provider", PROVIDER_TITLES[refund.provider])
    .inline("Order", input.orderId)
    .inline("Payment", input.paymentRef)
    .inline("Amount", `${amount} (${input.amount} minor units)`)
    .verbatim("Reason", input.reason)
    .inline("Refund id", input.refundId);
  return {
    title: sanitizeTitle(`Refund ${amount} on order ${input.orderId}`),
    ...builder.finish(),
    implementsRevert: false,
  };
}

type Described = RenderedDescription & { title: string; implementsRevert: boolean };

/** One action: its kind, what the approver reads, and the provider call that applies it. */
interface ActionDefinition<S extends { input: unknown }> {
  kind: ActionKind;
  describe(stored: S): Described;
  send(provider: PaymentProvider, input: S["input"]): Promise<unknown>;
}

export const ACTIONS: { [K in keyof Actions]: ActionDefinition<Actions[K]> } = {
  // A reader moves no money, but adds a device that can take it (stage 50, ADR 0774): asked only
  // by the host's own operation, which a human admin runs.
  register_reader: {
    kind: REGISTER_READER_KIND,
    describe: describeRegisterReader,
    send: (provider, input) => provider.registerReader(input),
  },
  remove_reader: {
    kind: REMOVE_READER_KIND,
    describe: describeRemoveReader,
    send: (provider, input) => provider.removeReader(input),
  },
  // Money leaves the org: a human decides every refund.
  refund: { kind: REFUND_KIND, describe: describeRefund, send: (p, input) => p.refund(input) },
  // A subscription change moves no money, but ends or keeps a customer's plan: an agent's session
  // waits for a person. The host's own call (ADR 0485) is applied at once by the host.
  cancel: {
    kind: CANCEL_KIND,
    describe: describeCancel,
    send: (p, input) => p.cancelSubscription(input),
  },
  resume: {
    kind: RESUME_KIND,
    describe: describeResume,
    send: (p, input) => p.resumeSubscription(input),
  },
  // A plan change and a pause change what the payer is charged (stage 32b).
  change: {
    kind: CHANGE_KIND,
    describe: describeChange,
    send: (p, input) => p.changeSubscription(input),
  },
  pause: {
    kind: PAUSE_KIND,
    describe: describePause,
    send: (p, input) => p.pauseSubscription(input),
  },
  void_update: {
    kind: VOID_UPDATE_KIND,
    describe: describeVoid,
    send: (p, input) => p.voidPendingUpdate(input),
  },
  unpause: {
    kind: UNPAUSE_KIND,
    describe: describeUnpause,
    send: (p, input) => p.unpauseSubscription(input),
  },
  // Where a customer's receipts go (stage 48, ADR 0712): asked only by the host, after the member
  // proved the address.
  customer_email: {
    kind: CUSTOMER_EMAIL_KIND,
    describe: describeEmail,
    send: (p, input) => p.updateCustomerEmail(input),
  },
};

export type ActionName = keyof Actions;

/** What the journal keeps of an action: its kind, the provider at submit time and the input. */
export type StoredAction = {
  [K in ActionName]: { kind: K } & Actions[K];
}[ActionName];
