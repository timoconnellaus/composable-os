// The Memberships pack's headless entry (stage 32b; ADRs 0418 and 0453): functions and hooks over
// the typed client, no markup. A client app imports it as `@composable-os/pack-memberships/client`
// and hands it its generated client; the memberships blocks render what it returns.
//
// Nothing here decides a price, a trial, whether an intro offer may be bought, or how many classes
// are left: the host does (`sellable`, the one-trial rule, `onePerPerson`, `allowance.get`). What
// takes money (subscribe, change plan, the provider's portal, buying a pass, cooling off) is the
// web's (the block lint); cancelling and staying are the phone app's too (ADR 2212). Pausing is
// staff's (decision 10).
// Whether a member may cool off (stage 44 step 7) is the host's: a block asks, and never works
// the window out on the device.
// Whether a change is an upgrade (now, prorated) or a downgrade (next period) is the host's.
import {
  type ClientHolding,
  createPhotoUpload,
  formatDay as day,
  formatMinor,
  formatMinuteOfDay,
  formatMajor as formatPrice,
  NOT_STARTED_WORDS,
  type OpenPhoto,
  type OrderQuoteOperation,
  type PackClient,
  packHooks,
  SIGNING_HOOKS_CALL,
  type SigningOperations,
  signingHooks,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import { t } from "../messages/en.ts";
import type { movePass, savePassType } from "../pass-tools.ts";
import type { buyPlan, plans, savePlan, staffPlans } from "../plan-tools.ts";
import type {
  buy,
  givePass,
  holdings,
  mine,
  passTypes,
  roomPlans,
  roomPlansSave,
  takePass,
  voidPass,
} from "../tools.ts";
import type {
  AskedOfProvider,
  CancelInput,
  Cancelled,
  LeavingRequest,
  LeavingTerms,
  SubscriptionLeaving,
} from "./leaving.ts";
import type {
  PauseAnswerInput,
  PauseAsk,
  PauseAsked,
  PauseAskInput,
  PauseInput,
  PauseUntilInput,
  SeenPause,
  SubscriptionPausing,
} from "./pausing.ts";
import { type PlanChoiceOf, planChoicesRequest } from "./plan-choices.ts";
import { chargedWords, type SubscriptionEvery, type SubscriptionPrice } from "./plan-prices.ts";
import { membershipsQueueRequest } from "./queue-filter.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

export * from "./follow.ts";
export * from "./leaving.ts";
export * from "./needs.ts";
export * from "./passes.ts";
export * from "./pausing.ts";
export * from "./pausing-form.ts";
export * from "./plan-choices.ts";
export * from "./plan-form.ts";
export * from "./plan-prices.ts";

export const PLAN = "memberships.plan";
export const PRICE = "memberships.price";
export const MEMBERSHIP = "memberships.membership";
export const PASS = "memberships.pass";
export const PASSTYPE = "memberships.passtype";

/** A subscription as its payer reads it (`subscription.list`, stage 32a). */
export interface MembershipSubscription {
  id: string;
  state:
    | "incomplete"
    | "expired"
    | "trialing"
    | "active"
    | "past_due"
    | "unpaid"
    | "paused"
    | "ended";
  planObject: string;
  planId: string;
  planTitle: string;
  /** One period's price, in the currency's minor unit, tax included. */
  amount: number;
  currency: string;
  interval: "week" | "month" | "year";
  /** Paid every this many of `interval`: 2 with week is every 2 weeks. */
  intervalCount: number;
  /** The plan's price it was agreed at. */
  priceId: string | null;
  /** The contract's last moment; null with no contract. */
  committedUntil: string | null;
  /** When it moves by itself to the price agreed to follow, and that price. */
  movesAt: string | null;
  movesTo: SubscriptionPrice | null;
  trialEnd: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  cancelAt: string | null;
  endedAt: string | null;
  actionUrl: string | null;
  createdAt: string;
  /** A plan change or a pause asked for and not over, or the pause it is in (stage 32b). */
  change?: SubscriptionChange | null;
  holderPersonId?: string | null;
  /** Staff only: who pays, and since when a payment has been failing. */
  payerPersonId?: string | null;
  failingSince?: string | null;
}

/**
 * A plan change, a pause, or a price moving as agreed when they joined (`move`, ADR 2111), as the
 * host shows it on the subscription (ADRs 0530, 0531).
 */
export interface SubscriptionChange {
  id: string;
  kind: "upgrade" | "downgrade" | "pause" | "move";
  state: "requested" | "waiting" | "applied" | "lapsed" | "withdrawn";
  toPlanId: string | null;
  toPlanTitle: string | null;
  toAmount: number | null;
  toInterval?: "week" | "month" | "year" | null;
  toIntervalCount?: number | null;
  pauseFrom: string | null;
  pauseUntil: string | null;
  effectiveAt: string | null;
  requestedAt: string;
  /** What came of asking the provider; `unknown`: its next event decides. */
  callOutcome?: "sent" | "pending" | "unknown" | "refused" | null;
  /** The provider's page to confirm an upgrade's charge (3D Secure), while it waits. */
  actionUrl?: string | null;
  /** What came of ending a pause early: refused or unknown, staff ask again. */
  endOutcome?: "sent" | "pending" | "unknown" | "refused" | null;
}

/** Why cooling off is not offered (`subscription.coolingOff`'s `why`). */
export type NotOffered =
  | "not_covered"
  | "off"
  | "continuation"
  | "ended"
  | "window_passed"
  | "used"
  | "nothing_paid";

/** Whether a subscription may be cooled off, as the host says (stage 44 step 7, ADR 0647). */
export interface CoolingOffStatus {
  subscriptionId: string;
  /** The host says the payer may end it now for a full refund: the only reason to show the button. */
  offered: boolean;
  why: NotOffered | null;
  days: number;
  /** The last day of the window, `YYYY-MM-DD` in the business's time zone. */
  until: string | null;
  endsAt: string | null;
  /** Paid and not refunded, in minor units. */
  refund: number;
  /** Joining fees the business keeps, inside what was paid and not in `refund` (ADR 2214). */
  kept: number;
  currency: string;
  coolOff: {
    state: "asked" | "ended" | "lapsed";
    asked: "sent" | "pending" | "unknown" | "refused" | null;
    askedBy: "payer" | "staff";
    askedAt: string;
    /** Open until then; if nothing ended by it, it lapses and the ordinary cancel works. */
    deadline: string;
    endedAt: string | null;
    finished: boolean;
    /** Staff asked to finish a lapsed one, not yet confirmed by the payment provider. */
    finishing: "asked" | "sent" | "pending" | "unknown" | "stuck" | null;
    /** A cancel of it waits for a person at the payments gatekeeper: nobody may ask again. */
    waiting: boolean;
    lapsedBecause: "deadline" | "action" | "end_time" | "used" | null;
    /** The host says this caller may ask the provider again now. */
    askAgain: boolean;
    /** Under way: the ordinary cancel waits. */
    open: boolean;
    /** Admins were told it is stuck. */
    staffTold: boolean;
    /** What it owes back (owed, once ended), and what has been refunded of that. */
    paid: number;
    refunded: number;
    refunds: "waiting" | "refunded" | "held" | null;
  } | null;
}

/** What subscription.coolOff answers. */
export interface CooledOff {
  id: string;
  /** lapsed: staff asked to finish one, not yet confirmed. */
  state: "asked" | "ended" | "lapsed";
  asked: "sent" | "pending" | "unknown" | null;
  refund: number;
  currency: string;
}

/** What subscription.change answers. */
export interface RequestedChange {
  id: string;
  changeId: string;
  kind: "upgrade" | "downgrade";
  effectiveAt: string | null;
  amount: number;
  currency: string;
  asked: "sent" | "pending" | "unknown" | "not_needed";
  requested: true;
}

/** Why the host gave no free trial (subscription.start's `noTrial`). */
export type NoTrial = "sign_in" | "used" | "permission" | "held" | "unconfirmed" | "continuation";

/** What subscription.start answers. */
export interface StartedSubscription {
  subscriptionId: string;
  url: string;
  amount: number;
  currency: string;
  interval: "week" | "month" | "year";
  intervalCount: number;
  priceId: string | null;
  /** Taken today, in the minor unit, joining fees with it. */
  today: number;
  fees: QuotedFee[];
  committedUntil: string | null;
  trialDays: number | null;
  freeUntil: string | null;
  noTrial: NoTrial | null;
  expiresAt: string | null;
}

/** A joining fee as the host charges it, in the minor unit. */
export interface QuotedFee {
  id: string;
  name: string;
  amount: number;
}

/** Payments of one amount, in the order they are taken (`subscription.quote`). */
export interface QuotedPayments {
  amount: number;
  from: string;
  /** Null: one payment by itself. */
  every: SubscriptionEvery | null;
  /** How many; null: until the member leaves. */
  times: number | null;
}

/** What subscription.quote answers, amounts in the minor unit. */
export interface PlanQuote {
  planId: string;
  planTitle: string;
  priceId: string | null;
  currency: string;
  amount: number;
  every: SubscriptionEvery | null;
  /** Taken today, joining fees with it. */
  today: number;
  /** Joining fees inside `today`; none for someone who already holds a plan (ADR 2200). */
  fees: QuotedFee[];
  trialDays: number | null;
  freeUntil: string | null;
  payments: QuotedPayments[];
  committedUntil: string | null;
  movesAt: string | null;
  endsAt: string | null;
  /** What leaving takes for somebody joining now; null: nothing is asked. */
  leaving: (LeavingTerms & { payments: number | null }) | null;
  /** The first and last day they may choose to start on instead of today; null: today only. */
  startChoice: { from: string; to: string } | null;
  /** The day chosen, YYYY-MM-DD: the first payment is then. */
  startsOn: string | null;
  /** It stops by itself then. */
  stopsAt: string | null;
  /** What makes it cheaper than the usual price: an offer, or a price for some people (ADR 2302). */
  offer: {
    title: string;
    usual: number;
    gift: string | null;
    /** Theirs only while something stays true, and what is paid once it does not. */
    standing: {
      until: string | null;
      after: { amount: number; every: SubscriptionEvery };
    } | null;
  } | null;
  code: "applied" | "better_offer" | "not_valid" | null;
}

/** The operations this entry calls, as the generated client types them. */
export type MembershipsOperations = SigningOperations & {
  "x.memberships.plans": { kind: "query" } & Io<typeof plans>;
  "x.memberships.passTypes": { kind: "query" } & Io<typeof passTypes>;
  "x.memberships.buyPlan": { kind: "mutation" } & Io<typeof buyPlan>;
  "x.memberships.staffPlans": { kind: "query" } & Io<typeof staffPlans>;
  "x.memberships.savePlan": { kind: "mutation" } & Io<typeof savePlan>;
  "x.memberships.buy": { kind: "mutation" } & Io<typeof buy>;
  "x.memberships.mine": { kind: "query" } & Io<typeof mine>;
  "x.memberships.holdings": { kind: "query" } & Io<typeof holdings>;
  "x.memberships.givePass": { kind: "mutation" } & Io<typeof givePass>;
  "x.memberships.savePassType": { kind: "mutation" } & Io<typeof savePassType>;
  "x.memberships.takePass": { kind: "mutation" } & Io<typeof takePass>;
  "x.memberships.movePass": { kind: "mutation" } & Io<typeof movePass>;
  "x.memberships.voidPass": { kind: "mutation" } & Io<typeof voidPass>;
  "x.memberships.roomPlans": { kind: "query" } & Io<typeof roomPlans>;
  "x.memberships.roomPlansSave": { kind: "mutation" } & Io<typeof roomPlansSave>;
  // Whom a member acts for (ADR 0540): the children whose memberships and passes they may see.
  "me.family": {
    kind: "query";
    input: Record<string, never>;
    output: {
      self: { personId: string; name: string };
      dependants: { personId: string; name: string }[];
      guardians: { personId: string; name: string }[];
    };
  };
  // Staff only: the pass types a person may be given by hand, as the admin lists them (stage 47).
  "needs.choices": {
    kind: "query";
    input: Record<string, never>;
    output: {
      lists: {
        of: string;
        label: string;
        id: string | null;
        title: string | null;
        ordered: boolean;
        items: { id: string; title: string }[];
      }[];
    };
  };
  "record.get": {
    kind: "query";
    input: { object: string; id: string };
    output: { id: string; values: Record<string, unknown> };
  };
  "record.update": {
    kind: "mutation";
    input: { object: string; id: string; values: Record<string, unknown> };
    output: { id: string; values: Record<string, unknown> };
  };
  "record.list": {
    kind: "query";
    input: { object: string; sort?: { field: string; direction?: "asc" | "desc" }; limit?: number };
    output: { items: { id: string; values: Record<string, unknown> }[]; nextCursor: string | null };
  };
  // Who a price is for (stage 170): a member sends their proof or gives their postcode; staff read
  // the kinds of proof the business takes.
  "me.proof.send": {
    kind: "mutation";
    input: { kindId: string; personId?: string | undefined; photoId?: string | undefined };
    output: { id: string };
  };
  "me.postcode.set": {
    kind: "mutation";
    input: { postcode: string; personId?: string | undefined };
    output: { postcode: string | null };
  };
  // What a pass comes to with a promo code (stage 170).
  "order.quote": OrderQuoteOperation;
  "proof.kinds": {
    kind: "query";
    input: { closed?: boolean };
    output: { items: { id: string; name: string }[] };
  };
  // A date of birth, asked for where the host needs one (stage 144): the member's own or that of a
  // child linked to them, given once; and staff's, with a list's ages for today.
  "me.birthDate.set": {
    kind: "mutation";
    input: { birthDate: string; personId?: string | undefined };
    output: { birthDate: string | null; age: number | null };
  };
  "person.birthDate.set": {
    kind: "mutation";
    input: { personId: string; birthDate: string | null };
    output: { personId: string; birthDate: string | null; age: number | null };
  };
  "order.checkout": {
    kind: "mutation";
    input: { id: string; token?: string; returnUrl: string };
    output: { url: string };
  };
  // What a plan comes to at one of its prices, before anyone pays (stage 151, ADR 2111).
  "subscription.quote": {
    kind: "query";
    input: {
      plan: { object: string; id: string };
      priceId?: string;
      once?: boolean;
      code?: string;
      personId?: string;
      startsOn?: string;
    };
    output: PlanQuote;
  };
  // A membership is a subscription to a plan (stage 32a): the host's own operations, web only.
  "subscription.start": {
    kind: "mutation";
    input: {
      plan: { object: string; id: string };
      /** Which of the plan's prices; needed when it has several. */
      priceId?: string;
      /** The day it starts, YYYY-MM-DD, inside the quote's `startChoice`. Left out: today. */
      startsOn?: string;
      code?: string;
      returnUrl: string;
      email?: string;
      /** The child it is for, linked to the parent who joins them and pays (ADR 2231). */
      holderPersonId?: string;
      offerId?: string;
      /**
       * A guest only: what they agreed to on the way (stage 44, ADR 0644), each
       * { versionId, typedName, signature?, answers? }, as the host's refusal asked.
       */
      agreements?: Record<string, unknown>[];
    };
    output: StartedSubscription;
  };
  "subscription.list": {
    kind: "query";
    input: {
      filter?: unknown;
      sort?: { field: string; direction?: "asc" | "desc" };
      limit?: number;
    };
    output: { items: MembershipSubscription[]; nextCursor: string | null };
  };
  "subscription.cancel": {
    kind: "mutation";
    input: CancelInput;
    output: Cancelled;
  };
  // What leaving comes to, before anybody asks, and what staff answer (stage 161, ADR 2212).
  "subscription.leaving": {
    kind: "query";
    input: { ids: string[] };
    output: { items: SubscriptionLeaving[] };
  };
  "subscription.leavingRequests": {
    kind: "query";
    input: Record<string, never>;
    output: { items: LeavingRequest[] };
  };
  "subscription.leavingAnswer": {
    kind: "mutation";
    input: { id: string; allow: boolean; endsOn?: string; answer?: string };
    output: {
      id: string;
      state: "leaving" | "declined";
      lastDay: string | null;
      asked: AskedOfProvider;
    };
  };
  // Pausing: what it takes, and doing it inside the rules (stage 162, ADR 2221).
  "subscription.pausing": {
    kind: "query";
    input: {
      ids: string[];
      startsOn?: string;
      backOn?: string;
      special?: string;
      free?: boolean;
    };
    output: { items: SubscriptionPausing[] };
  };
  "subscription.pauseUntil": {
    kind: "mutation";
    input: PauseUntilInput;
    output: { id: string; changeId: string; backOn: string; asked: PauseAsked; requested: true };
  };
  "subscription.pauseAsk": {
    kind: "mutation";
    input: PauseAskInput;
    output: { id: string; askId: string; state: "asked" | "withdrawn" };
  };
  "subscription.pauseAsks": {
    kind: "query";
    input: Record<string, never>;
    output: { items: PauseAsk[] };
  };
  "subscription.pauseAnswer": {
    kind: "mutation";
    input: PauseAnswerInput;
    output: {
      id: string;
      state: "agreed" | "declined";
      startsOn: string | null;
      backOn: string | null;
      asked: PauseAsked | null;
    };
  };
  // A photo that proves a reason to leave free (stage 150's private files).
  "photo.checkUpload": {
    kind: "query";
    input: { use: "shared" | "private" | "profile"; person?: string; bytes: number };
    output: { ok: true };
  };
  "photo.open": { kind: "query"; input: { ids: string[] }; output: { items: OpenPhoto[] } };
  "subscription.resume": {
    kind: "mutation";
    input: { id: string };
    output: { id: string; asked: "sent" | "pending" | "unknown"; requested: true };
  };
  "subscription.portal": {
    kind: "mutation";
    input: { returnUrl: string };
    output: { url: string };
  };
  // Stage 32b: another plan (a member's own, on the web; staff any) and a pause (staff only).
  "subscription.change": {
    kind: "mutation";
    input: { id: string; planId: string; priceId?: string; reason?: string };
    output: RequestedChange;
  };
  // Stage 44 step 7 (ADR 0647): whether a payer may end their own in its cooling-off period, and
  // ending it (web only).
  "subscription.coolingOff": {
    kind: "query";
    input: { ids: string[] };
    output: { items: CoolingOffStatus[] };
  };
  "subscription.coolOff": {
    kind: "mutation";
    input: { id: string };
    output: CooledOff;
  };
  "subscription.pause": {
    kind: "mutation";
    input: PauseInput;
    output: {
      id: string;
      changeId: string;
      from: string | null;
      until: string;
      asked: PauseAsked;
      requested: true;
    };
  };
  "subscription.unpause": {
    kind: "mutation";
    input: { id: string; seen?: SeenPause; reason?: string };
    output: { id: string; asked: PauseAsked; requested: true };
  };
  // Staff: the people a list names, by id (the memberships queue's names, stage 96 step 9).
  "person.list": {
    kind: "query";
    input: { filter?: unknown; fields?: string[]; limit?: number };
    output: { items: { id: string; displayName?: string }[]; nextCursor: string | null };
  };
};

export type MembershipsClient = PackClient<MembershipsOperations>;
type Out<N extends keyof MembershipsOperations> = MembershipsOperations[N]["output"];

/** One membership or pass of the member's, as `mine` gives it. */
export type Holding = Out<"x.memberships.mine">["holdings"][number];
/** A plan on sale, as `plans` gives it. */
export type Plan = Out<"x.memberships.plans">["plans"][number];
/** One of its prices. */
export type PlanPrice = Plan["prices"][number];
/** A plan as staff see and save it. */
export type StaffPlan = Out<"x.memberships.staffPlans">["plans"][number];
/** What the plan editor saves. */
export type PlanInput = MembershipsOperations["x.memberships.savePlan"]["input"];
/** A pass type on sale, as `passTypes` gives it. */
export type PassType = Out<"x.memberships.passTypes">["passTypes"][number];

// --- Display only ---------------------------------------------------------------------------------

/**
 * A price as the host gave it (`$99.00`) and a date as a reader sees it (`3 Dec 2026`), as every
 * screen words them (`@composable-os/client`, issue #577). Display only: never worked out.
 */
export { day, formatPrice };

/** Minutes after midnight as a clock time; the end of the day is midnight. */
const clock = (minute: number) => (minute === 1440 ? "midnight" : formatMinuteOfDay(minute));
const DAY_NAMES = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** What a pass pays for, by what it covers: "class", "one-to-one session", "room". */
const COVERED = [
  ["classes", "class", "classes"],
  ["sessions", "one-to-one session", "one-to-one sessions"],
  ["rooms", "room", "rooms"],
] as const;

/**
 * Where it works, for a business with more than one location: "All locations", "Your location" or
 * their names. Null with one, when there is nothing to say (stage 168).
 */
export function worksWhere(
  item: { worksAt: "every" | "home" | "chosen"; locationNames: readonly string[] | null },
  /** Whose it is, as this reader says it: staff read "Home location". */
  home = "Your location",
): string | null {
  if (!item.locationNames) return null;
  if (item.worksAt === "every") return "All locations";
  if (item.worksAt === "home") return home;
  return new Intl.ListFormat("en-GB").format(item.locationNames) || null;
}

/** What a plan or pass allows, in words: `3 classes a week · Mon, Wed · from 9:00 am before 4:00 pm`. */
export function allowsWords(item: {
  uses: number | null;
  per?: "total" | "week" | "month" | null;
  weekdays: readonly string[];
  fromMinute: number | null;
  untilMinute: number | null;
  /** What it pays for; left out or empty: classes. */
  covers?: readonly string[];
}): string {
  const per = item.per === "month" ? " a month" : item.per === "week" ? " a week" : "";
  const on = COVERED.filter(
    ([what]) => item.covers?.includes(what) || (what === "classes" && !item.covers?.length),
  );
  // "class or one-to-one session" of one, "classes, one-to-one sessions and rooms" of many.
  const what = (one: boolean) =>
    on
      .map(([, single, many]) => (one ? single : many))
      .join(", ")
      .replace(/, ([^,]*)$/, one ? " or $1" : " and $1");
  const count =
    item.uses === null ? `Unlimited ${what(false)}` : `${item.uses} ${what(item.uses === 1)}${per}`;
  const days = item.weekdays.length
    ? item.weekdays.map((d) => DAY_NAMES[Number(d)] ?? d).join(", ")
    : "";
  const times =
    item.fromMinute !== null || item.untilMinute !== null
      ? `${item.fromMinute !== null ? `from ${clock(item.fromMinute)}` : ""}${item.fromMinute !== null && item.untilMinute !== null ? " " : ""}${item.untilMinute !== null ? `before ${clock(item.untilMinute)}` : ""}`
      : "";
  return [count, days, times].filter(Boolean).join(" · ");
}

/**
 * What is left of a holding, in words, from the host's count: `2 of 3 left this week`. Display
 * only: whether it can pay for a class is the host's, at booking.
 */
export function leftWords(h: Holding): string {
  if (h.waits && h.status === "active") return h.uses === null ? "Not started" : `${h.uses} left`;
  if (!h.live) {
    if (h.status === "void") return "Void";
    if (h.until && Date.parse(h.until) <= Date.now()) return `Ended ${day(h.until)}`;
    if (h.status === "paused") return "Paused";
    if (h.status === "unpaid" || h.status === "ended") return "Not active";
    if (h.period && h.period.left === 0) return "None left";
    return "Not active";
  }
  const p = h.period;
  if (!p || p.left === null) return "Unlimited";
  const when = h.per === "week" ? " this week" : h.per === "month" ? " this month" : "";
  return h.uses !== null ? `${p.left} of ${h.uses} left${when}` : `${p.left} left${when}`;
}

/** What a membership's subscription means to its payer, in words. Display only. */
export function subscriptionStatus(sub: MembershipSubscription): string {
  const ends = sub.cancelAtPeriodEnd ? sub.currentPeriodEnd : sub.cancelAt;
  switch (sub.state) {
    case "trialing":
      if (!(ends ?? sub.trialEnd ?? sub.currentPeriodEnd)) return NOT_STARTED_WORDS;
      return ends
        ? `Free, ending on ${day(ends)}: nothing will be charged`
        : `Free until ${day(sub.trialEnd ?? sub.currentPeriodEnd)}, then charged ${chargedWords(sub)}`;
    case "active":
      return ends
        ? `Active until ${day(ends)}, then it ends`
        : `Active: next charge on ${day(sub.currentPeriodEnd)}`;
    case "past_due":
      return sub.actionUrl
        ? "A payment needs you to confirm it"
        : "A payment failed: the payment provider will try again";
    case "unpaid":
      return "Unpaid: update your card to keep booking";
    case "paused":
      return sub.change?.kind === "pause" && sub.change.pauseUntil
        ? `Paused until ${day(sub.change.pauseUntil)}`
        : "Paused";
    case "incomplete":
      return "Waiting for its first payment";
    case "expired":
      return "Never started: its first payment did not go through";
    case "ended":
      return `Ended${sub.endedAt ? ` on ${day(sub.endedAt)}` : ""}`;
  }
}

/**
 * A plan change or a pause waiting, in words, from the host's record: `Changing to Unlimited once
 * its charge is paid`, `Changes to One a week on 3 Dec 2026`, `Paused from 1 Dec to 21 Dec`.
 * Display only: null when nothing waits.
 */
export function changeWords(sub: MembershipSubscription): string | null {
  const c = sub.change;
  if (!c) return null;
  if (c.kind === "pause") {
    if (c.endOutcome === "refused" || c.endOutcome === "unknown") {
      return "Ending the pause did not finish: ask again";
    }
    if (c.state === "applied") return null;
    return `Pause asked: ${c.pauseFrom ? `from ${day(c.pauseFrom)}` : "from now"} until ${day(c.pauseUntil)}`;
  }
  // Agreed when they joined: what it moves to and when is said with the contract (moveWords).
  if (c.kind === "move") return null;
  if (c.state === "lapsed")
    return `The change to ${c.toPlanTitle} was not paid, so it did not happen`;
  if (c.endOutcome === "refused" || c.endOutcome === "unknown") {
    return `Withdrawing the change to ${c.toPlanTitle} did not finish: staff are asking again`;
  }
  if (c.kind === "upgrade") {
    return c.actionUrl
      ? `Changing to ${c.toPlanTitle}: confirm its payment to finish`
      : `Changing to ${c.toPlanTitle} once its charge is paid`;
  }
  return `Changes to ${c.toPlanTitle} on ${day(c.effectiveAt)}`;
}

/** Whether the payer may ask for a plan change now: active, not ending, nothing else waiting. */
export const canChangePlan = (sub: MembershipSubscription) =>
  sub.state === "active" &&
  !sub.cancelAtPeriodEnd &&
  sub.cancelAt === null &&
  (!sub.change || sub.change.state === "lapsed" || sub.change.state === "applied");

/** What a member is told when the host refuses a plan change (its `rule`). Display only. */
export function changeRefusalWords(details: { rule?: unknown } | undefined): string {
  switch (details?.rule) {
    case "change_open":
      return "A change is already waiting on your membership.";
    case "ending":
      return "Your membership is set to end: keep it going first.";
    case "state":
      return "Your membership cannot be changed just now.";
    case "same_plan":
      return "That is the plan you are on.";
    case "sale_window":
    case "not_for_sale":
    case "choose_price":
      return "That price is not on sale just now.";
    default:
      return "We could not change your plan.";
  }
}

/** A price in minor units as the host gave it (`1999` AUD is `$19.99`). Display only. */
/** A `YYYY-MM-DD` day as a reader sees it (`3 Dec 2026`), never shifted by the reader's zone. */
export { day as localDay, formatMinor };

/**
 * The words beside the cancel button while the host offers cooling off: "You can cancel for a
 * full refund until 3 Dec 2026". Null when it is not offered. Display only: the window is the
 * host's (`subscription.coolingOff`), never worked out here.
 */
export function coolingOffWords(status: CoolingOffStatus | undefined): string | null {
  if (!status?.offered) return null;
  if (status.kept > 0) {
    return t("gym.memberships.leaving.coolingKept", {
      amount: formatMinor(status.refund, status.currency),
      day: day(status.until),
      kept: formatMinor(status.kept, status.currency),
    });
  }
  return `You can cancel for a full refund until the end of ${day(status.until)}.`;
}

/**
 * Why a member who might have expected it cannot cool off, in words: the period has passed, or
 * they cooled off before. Null otherwise (no cooling off on the plan or for them, or a free trial,
 * where the ordinary cancel ends it at no charge). Display only, from the host's `why`.
 */
export function coolingOffClosedWords(status: CoolingOffStatus | undefined): string | null {
  if (!status || status.offered || status.coolOff) return null;
  if (status.why === "window_passed") {
    return `The cooling-off period ended at the end of ${day(status.until)}.`;
  }
  if (status.why === "used") {
    return "Cooling off has been used for this member before: it is once per member.";
  }
  return null;
}

/**
 * Where a cooling off asked for has got, in words, from the host's record. Null when none was
 * asked.
 */
export function coolOffProgressWords(
  status: CoolingOffStatus | undefined,
  /** Name the amounts (the web); the app, which shows no money, leaves them out. */
  { amounts = true }: { amounts?: boolean } = {},
): string | null {
  const c = status?.coolOff;
  if (!c || !status) return null;
  const sum = (n: number) => (amounts ? ` of ${formatMinor(n, status.currency)}` : "");
  const money = sum(c.state === "ended" ? c.paid - c.refunded : status.refund);
  const told = c.staffTold ? " The business has been told." : "";
  if (c.state === "lapsed") {
    return c.lapsedBecause === "used"
      ? "Cooling off has been used for this member before: this one did not count. Ask the business about any refund."
      : "Your cooling off did not end the membership in time, so it lapsed: you can cancel it as usual. Ask the business about any refund.";
  }
  if (c.state === "asked") {
    const until = ` If it has not ended by ${day(c.deadline)}, it lapses and you can cancel it as usual.`;
    if (c.asked === "refused") {
      return c.askAgain
        ? `Ending it in the cooling-off period did not go through: ask again.${told}${until}`
        : `Ending it in the cooling-off period did not go through.${told}${until}`;
    }
    if (c.asked === "pending") {
      return `You asked to end it in the cooling-off period: it waits for the business to confirm.${until}`;
    }
    return c.asked === "unknown" || c.asked === null
      ? `You asked to end it in the cooling-off period. We have not heard back from the payment provider yet.${told}${until}`
      : "You asked to end it in the cooling-off period. It shows as ended here once the payment provider confirms.";
  }
  switch (c.refunds) {
    case "refunded":
      return `Ended in the cooling-off period: refunded${amounts ? ` (${formatMinor(c.refunded, status.currency)})` : ""}.`;
    case "held":
      return `Ended in the cooling-off period. A refund${money} is owed; the business will contact you about it.`;
    default:
      return `Ended in the cooling-off period. A ${status.kept > 0 ? "" : "full "}refund${money} is owed: the business approves it, then it goes back to how you paid.`;
  }
}

/** What a payer is told when the host refuses cooling off (its `reason`). Display only. */
export function coolOffRefusalWords(
  details: { rule?: unknown; reason?: unknown } | undefined,
): string {
  if (details?.rule === "provider_refused") {
    return "The payment provider did not end your membership, so nothing changed. Try again.";
  }
  switch (details?.reason) {
    case "window_passed":
      return "The cooling-off period has ended. You can still cancel at the end of the period.";
    case "used":
      return "Cooling off has been used for this member before: it is once per member.";
    case "waiting":
      return "Ending your membership waits for the business to confirm: there is nothing to ask again until then.";
    case "nothing_paid":
      return "Nothing has been paid yet: cancel instead, and it ends with the free time at no charge.";
    case "continuation":
      return "Cooling off is for new members: this membership was not started as a new one here.";
    case "off":
    case "not_covered":
      return "This membership has no cooling-off period.";
    case "ended":
      return "This membership has ended.";
    default:
      return "We could not end your membership just now. Try again.";
  }
}

/** Whether a subscription is still the payer's to cancel, resume or pay (not ended). */
export const isLive = (sub: MembershipSubscription) =>
  sub.state !== "ended" && sub.state !== "expired";

/** What a member is told when the host refuses a pass (its `rule` and `reason`). Display only. */
export function refusalWords(details: { rule?: unknown; reason?: unknown } | undefined): string {
  if (details?.rule === "once_per_person") {
    switch (details.reason) {
      case "sign_in":
        return "This offer is one per person: sign in to buy it.";
      case "used":
        return "This offer is one per person, and you have had yours.";
      case "held":
        return "This offer is one per person, and an order for yours is waiting to be paid.";
      default:
        return "This offer is one per person.";
    }
  }
  if (details?.rule === "sale_window" || details?.rule === "not_for_sale") {
    return "This is not on sale just now.";
  }
  return "We could not start your order.";
}

// --- Hooks ---------------------------------------------------------------------------------------

export type { UseMutation, UseQuery } from "@composable-os/client";

/**
 * The operations each hook calls (ADR 0453). The public's client gets the plans, the pass types,
 * buying and subscribing; a customer's client also what they hold and their subscriptions; the
 * staff client a person's holdings and giving or voiding a pass.
 */
export const MEMBERSHIPS_HOOKS_CALL = {
  usePlans: ["x.memberships.plans"],
  // What a price comes to today and after, before joining (stage 151).
  useQuote: ["subscription.quote"],
  useBuyPlan: ["x.memberships.buyPlan", "order.checkout"],
  // Staff: every plan with its prices, and the plan editor's save (stage 151).
  useStaffPlans: ["x.memberships.staffPlans"],
  useSavePlan: ["x.memberships.savePlan"],
  useNeedsChoices: ["needs.choices"],
  usePassType: ["record.get"],
  useSavePassTypeRecord: ["record.update"],
  usePlanChoices: ["record.list"],
  usePassTypes: ["x.memberships.passTypes"],
  useBuyPass: ["x.memberships.buy", "order.checkout"],
  useTakePass: ["x.memberships.takePass"],
  usePassQuote: ["order.quote"],
  useMine: ["x.memberships.mine"],
  useFamily: ["me.family"],
  useHoldings: ["x.memberships.holdings"],
  useGivePass: ["x.memberships.givePass"],
  useSavePassType: ["x.memberships.savePassType"],
  useMovePass: ["x.memberships.movePass"],
  useVoidPass: ["x.memberships.voidPass"],
  // Which plans include a room (stage 158): asked by Bookings' Rooms set-up screen.
  useRoomPlans: ["x.memberships.roomPlans"],
  useRoomPlansSave: ["x.memberships.roomPlansSave"],
  useStaffPassTypes: ["record.list"],
  useGiveBirthDate: ["me.birthDate.set"],
  ...SIGNING_HOOKS_CALL,
  useAddBirthDate: ["person.birthDate.set"],
  useSendProof: ["me.proof.send"],
  useGivePostcode: ["me.postcode.set"],
  useProofKinds: ["proof.kinds"],
  // A membership's billing (stage 32a's flows). Every action is the web's: a native block may
  // read the subscription only (the block lint).
  useSubscribe: ["subscription.start"],
  useMySubscriptions: ["subscription.list"],
  useCancelSubscription: ["subscription.cancel"],
  // Stage 161 (ADR 2212): what leaving comes to, read before cancelling; the photo that proves a
  // reason to leave free; and staff's answers.
  useLeaving: ["subscription.leaving"],
  useProofUpload: ["photo.checkUpload"],
  useLeavingRequests: ["subscription.leavingRequests"],
  useLeavingAnswer: ["subscription.leavingAnswer"],
  useProofs: ["photo.open"],
  useResumeSubscription: ["subscription.resume"],
  useBillingPortal: ["subscription.portal"],
  // Stage 162 (ADR 2221): what pausing takes; pausing, coming back and making it longer inside the
  // rules; asking staff; and staff's answers.
  usePausing: ["subscription.pausing"],
  usePauseUntil: ["subscription.pauseUntil"],
  usePauseAsk: ["subscription.pauseAsk"],
  usePauseAsks: ["subscription.pauseAsks"],
  usePauseAnswer: ["subscription.pauseAnswer"],
  // Stage 32b (ADRs 0530, 0531): a member's plan change (web only); pausing and ending a pause (a
  // member's own since stage 162), and staff's read of a person's membership subscriptions.
  useChangePlan: ["subscription.change"],
  usePauseSubscription: ["subscription.pause"],
  useUnpauseSubscription: ["subscription.unpause"],
  useSubscriptionsOf: ["subscription.list"],
  // Stage 44 step 7 (ADR 0647): what the host says of cooling off (read anywhere), and ending a
  // membership in it (web only, like every billing action).
  useCoolingOff: ["subscription.coolingOff"],
  useCoolOff: ["subscription.coolOff"],
  // Stage 96 step 9: the memberships that need someone (failing, not yet paid, ending, paused),
  // and the names of the people who hold them (staff).
  useMembershipsQueue: ["subscription.list"],
  usePeopleNames: ["person.list"],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const memberships = createMembershipsHooks({ useQuery, useMutation }, api)`. The hooks a client
 * cannot back are not there, and calling one does not compile.
 */
export function createMembershipsHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, MEMBERSHIPS_HOOKS_CALL, (api: MembershipsClient) =>
    allMembershipsHooks(react, api),
  );
}

function allMembershipsHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  api: MembershipsClient,
) {
  const { useQuery, useMutation } = react;
  return {
    /**
     * The membership plans on sale, with the host's prices and trial days, and whether each is for
     * the member's age, or that of a child linked to them (`personId`).
     */
    usePlans(input: { personId?: string } = {}) {
      return useQuery(api.query("x.memberships.plans", input));
    },
    /** The passes on sale, with the host's prices and ages. */
    usePassTypes(input: { personId?: string } = {}) {
      return useQuery(api.query("x.memberships.passTypes", input));
    },
    /** The member's date of birth, or a child's (`personId`), where the host asked for it. */
    useGiveBirthDate() {
      return useMutation({ ...api.mutation("me.birthDate.set"), gcTime: 0 });
    },
    /** Ask for a price that needs proof (stage 170): theirs once the gym has checked their card. */
    useSendProof() {
      return useMutation(api.mutation("me.proof.send"));
    },
    /** Their postcode, or their child's, given once, for what is for locals. */
    useGivePostcode() {
      return useMutation({ ...api.mutation("me.postcode.set"), gcTime: 0 });
    },
    /** Staff: the kinds of proof the business takes. */
    useProofKinds() {
      return useQuery(api.query("proof.kinds", {}));
    },
    /** A parent or guardian signs first (ADR 2232): a parent here, or a child asks theirs. */
    ...signingHooks(react, api),
    /**
     * What a plan comes to at one of its prices: taken today, each payment after, the contract's
     * last day. The host's answer, the same it keeps to when they join. `forPersonId`: the child
     * who joins, who may pay a joining fee their parent does not.
     */
    useQuote(
      planId: string,
      price: { id: string; once: boolean } | null,
      more: {
        forPersonId?: string | null | undefined;
        code?: string | null | undefined;
        /** The day they would start, when they chose one. */
        startsOn?: string | null | undefined;
      } = {},
    ) {
      return useQuery({
        ...api.query("subscription.quote", {
          plan: { object: PLAN, id: planId },
          ...(price ? { priceId: price.id, once: price.once } : {}),
          ...(more.code ? { code: more.code } : {}),
          ...(more.forPersonId ? { personId: more.forPersonId } : {}),
          ...(more.startsOn && !price?.once ? { startsOn: more.startsOn } : {}),
        }),
        enabled: price !== null,
      });
    },
    /** Start an order for a plan paid once upfront; then `checkout` it (web only). */
    useBuyPlan() {
      return {
        start: useMutation({ ...api.mutation("x.memberships.buyPlan"), gcTime: 0 }),
        checkout: useMutation(api.mutation("order.checkout")),
      };
    },
    /** Staff: every plan, with its prices and how many hold it. */
    useStaffPlans() {
      return useQuery(api.query("x.memberships.staffPlans", {}));
    },
    /** Staff: save a plan with its prices, as a draft or on sale. */
    useSavePlan() {
      return useMutation(api.mutation("x.memberships.savePlan"));
    },
    /** Staff: the levels and skills a plan or a pass type can need first (stage 157). */
    useNeedsChoices() {
      return useQuery(api.query("needs.choices", {}));
    },
    /** Staff: one pass type, on its own page. */
    usePassType(id: string) {
      return useQuery(api.query("record.get", { object: PASSTYPE, id }));
    },
    /** Staff who may: change a pass type. */
    useSavePassTypeRecord() {
      return useMutation(api.mutation("record.update"));
    },
    /** Staff: the class types or the one-to-one services a plan can be limited to, by name. */
    usePlanChoices(of: PlanChoiceOf) {
      return useQuery(api.query("record.list", planChoicesRequest(of)));
    },
    /** Staff: someone's date of birth, added where they had none. */
    useAddBirthDate() {
      return useMutation({ ...api.mutation("person.birthDate.set"), gcTime: 0 });
    },
    /**
     * Staff: every pass type, by title, for giving one by hand (stage 47). The staff client's
     * record read; a customer's client cannot back it.
     */
    useStaffPassTypes() {
      return useQuery(
        api.query("record.list", {
          object: PASSTYPE,
          sort: { field: "title", direction: "asc" },
          limit: 100,
        }),
      );
    },
    /** What one pass comes to with a promo code, as the host prices it; asked for once there is one. */
    usePassQuote(passTypeId: string, code: string | null, forPersonId?: string | null) {
      return useQuery({
        ...api.query("order.quote", {
          lines: [{ object: PASSTYPE, id: passTypeId, quantity: 1 }],
          ...(code ? { code } : {}),
          ...(forPersonId ? { forPersonId } : {}),
        }),
        enabled: code !== null,
      });
    },
    /** Start an order for a pass; then `checkout` it on the provider's page (web only). */
    useBuyPass() {
      return {
        // A visitor's agreements (a name typed, a signature, health answers) go in this call:
        // not kept in the app's cache once it is over (stage 44).
        start: useMutation({ ...api.mutation("x.memberships.buy"), gcTime: 0 }),
        checkout: useMutation(api.mutation("order.checkout")),
      };
    },
    /** Take a pass that costs nothing and is one for each person, signed in (stage 187). */
    useTakePass() {
      return useMutation({ ...api.mutation("x.memberships.takePass"), gcTime: 0 });
    },
    /**
     * The signed-in member's memberships and passes, with the host's count of what is left; with
     * a child's id (from `useFamily`), that child's, where the host shows them to a guardian.
     */
    useMine(personId?: string) {
      return useQuery(api.query("x.memberships.mine", personId ? { personId } : {}));
    },
    /** Who the member acts for: themselves and the children the gym linked to them. */
    useFamily() {
      return useQuery(api.query("me.family", {}));
    },
    /** Staff: one person's memberships and passes. */
    useHoldings(personId: string) {
      return useQuery(api.query("x.memberships.holdings", { personId }));
    },
    /** Staff (a person): give a pass by hand, with a reason. */
    useGivePass() {
      return useMutation(api.mutation("x.memberships.givePass"));
    },
    /** Staff: save a pass type, a new one or one there is (stage 182). */
    useSavePassType() {
      return useMutation(api.mutation("x.memberships.savePassType"));
    },
    /** Staff (a person): start a pass, or move its days, with a reason. */
    useMovePass() {
      return useMutation(api.mutation("x.memberships.movePass"));
    },
    /** Staff (a person): void a pass given by hand, with a reason. */
    useVoidPass() {
      return useMutation(api.mutation("x.memberships.voidPass"));
    },
    /** Staff: each plan with the rooms it includes, and how many room bookings a week it gives. */
    useRoomPlans() {
      return useQuery(api.query("x.memberships.roomPlans", {}));
    },
    /** Staff: say which plans include a room. */
    useRoomPlansSave() {
      return useMutation(api.mutation("x.memberships.roomPlansSave"));
    },
    /** Start a membership: the host opens the provider's page (web only); the trial is the host's. */
    useSubscribe() {
      // A guest's agreements go in this call: not kept in the app's cache after it (stage 44).
      return useMutation({ ...api.mutation("subscription.start"), gcTime: 0 });
    },
    /** The signed-in payer's own membership subscriptions, newest first. */
    useMySubscriptions() {
      return useQuery(
        api.query("subscription.list", {
          filter: { field: "planObject", op: "eq", value: PLAN },
          limit: 20,
        }),
      );
    },
    /**
     * Cancel a membership: the host works out the last day from the terms agreed to, and refuses
     * when it no longer comes to what `seen` says the person was shown.
     */
    useCancelSubscription() {
      return useMutation(api.mutation("subscription.cancel"));
    },
    /** What leaving each of these comes to: the last day, every payment, the fee and the reasons. */
    useLeaving(ids: readonly string[]) {
      const list = [...ids].slice(0, 20);
      const query = api.query("subscription.leaving", { ids: list });
      return useQuery({ ...query, enabled: list.length > 0 });
    },
    /**
     * Sends the photo that proves a reason to leave free, from a page on the business's own site.
     * The phone app sends its own with `createPhotoUpload` and its session.
     */
    useProofUpload() {
      // It reads its own operation alone, which this hook's list says the client holds.
      type Client = Parameters<typeof createPhotoUpload>[0];
      return createPhotoUpload(api as unknown as Client, { baseUrl: "" });
    },
    /** Staff: everybody waiting for an answer about leaving, the longest first. */
    useLeavingRequests() {
      return useQuery(api.query("subscription.leavingRequests", {}));
    },
    /** Staff (a person): say yes or no to one of them. */
    useLeavingAnswer() {
      return useMutation(api.mutation("subscription.leavingAnswer"));
    },
    /** Staff: the addresses of the photos sent as proof. They stop working in minutes. */
    useProofs(ids: readonly string[]) {
      const list = [...ids].slice(0, 50);
      const query = api.query("photo.open", { ids: list });
      return useQuery({ ...query, enabled: list.length > 0 });
    },
    /** Undo that, before the last day. */
    useResumeSubscription() {
      return useMutation(api.mutation("subscription.resume"));
    },
    /** The provider's portal for their card and past invoices (web only, never in a frame). */
    useBillingPortal() {
      return useMutation(api.mutation("subscription.portal"));
    },
    /**
     * Move their own membership to another plan (web only): the host decides an upgrade (now,
     * prorated, applied once paid) or a downgrade (from the next period).
     */
    useChangePlan() {
      return useMutation(api.mutation("subscription.change"));
    },
    /**
     * What pausing each of these takes: whether they can, the rule that stops them, every length
     * allowed from a day with what it comes to, and the pause they are in.
     */
    usePausing(
      ids: readonly string[],
      ask: { startsOn?: string | null; backOn?: string | null; special?: string | null } = {},
    ) {
      const list = [...ids].slice(0, 20);
      const query = api.query("subscription.pausing", {
        ids: list,
        ...(ask.startsOn ? { startsOn: ask.startsOn } : {}),
        ...(ask.backOn ? { backOn: ask.backOn } : {}),
        ...(ask.special ? { special: ask.special } : {}),
      });
      return useQuery({ ...query, enabled: list.length > 0 });
    },
    /** Give the pause they are in another end. */
    usePauseUntil() {
      return useMutation(api.mutation("subscription.pauseUntil"));
    },
    /** Ask staff for a pause, for a special reason say, or take that back. */
    usePauseAsk() {
      return useMutation(api.mutation("subscription.pauseAsk"));
    },
    /** Staff: everybody waiting for an answer about pausing, the longest first. */
    usePauseAsks() {
      return useQuery(api.query("subscription.pauseAsks", {}));
    },
    /** Staff (a person): say yes or no to one of them. */
    usePauseAnswer() {
      return useMutation(api.mutation("subscription.pauseAnswer"));
    },
    /**
     * Pause a membership: their own inside the rules it was joined with, or staff (a person) any,
     * past a rule with a reason. Refused when it no longer comes to what `seen` says.
     */
    usePauseSubscription() {
      return useMutation(api.mutation("subscription.pause"));
    },
    /** End a pause now, or withdraw one not yet started: their own, or staff any. */
    useUnpauseSubscription() {
      return useMutation(api.mutation("subscription.unpause"));
    },
    /**
     * Whether each of these subscriptions may be ended in its cooling-off period, and how far one
     * asked for has got. The host decides; a block shows the button only when `offered`.
     */
    useCoolingOff(ids: readonly string[]) {
      const list = [...ids].slice(0, 20);
      const query = api.query("subscription.coolingOff", { ids: list });
      return useQuery({ ...query, enabled: list.length > 0 });
    },
    /** End their own membership in its cooling-off period, for a full refund (web only). */
    useCoolOff() {
      return useMutation(api.mutation("subscription.coolOff"));
    },
    /**
     * Staff: every membership that needs someone, as the host lists them: a payment failing or
     * waiting to be confirmed, the first payment not made, set to end, or paused. The queue
     * groups them; which state a subscription is in is the provider's, mirrored by the host.
     */
    useMembershipsQueue() {
      return useQuery(api.query("subscription.list", membershipsQueueRequest(PLAN)));
    },
    /** Staff: the names of these people, for a list that holds their ids. */
    usePeopleNames(ids: readonly string[]) {
      const list = [...new Set(ids)].slice(0, 100);
      const query = api.query("person.list", {
        filter: { field: "id", op: "in", value: list },
        fields: ["id", "displayName"],
        limit: 100,
      });
      return useQuery({ ...query, enabled: list.length > 0 });
    },
    /** Staff: the membership subscriptions one person holds. */
    useSubscriptionsOf(personId: string) {
      return useQuery(
        api.query("subscription.list", {
          filter: {
            and: [
              { field: "planObject", op: "eq", value: PLAN },
              { field: "holderPersonId", op: "eq", value: personId },
            ],
          },
          limit: 20,
        }),
      );
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls: `Pick<MembershipsHooks, "useMine">`. */
export type MembershipsHooks = ReturnType<typeof allMembershipsHooks>;
