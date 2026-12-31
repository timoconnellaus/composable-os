// Leaving a membership, as its screens say it (stage 161, ADR 2212): what a member is shown before
// they cancel, line by line, what they see once they have, and what staff answer. The website and the
// phone app draw the same lines from here. Words only: the last day, every payment and the fee are
// the host's (`subscription.leaving`), and it refuses a cancel whose figures have changed since.
import { formatDay, formatMinor } from "@composable-os/client";
import { t } from "../messages/en.ts";

/** What somebody agreed to when they joined, whatever the plan says now. */
export interface LeavingTerms {
  notice: { unit: "days" | "weeks" | "months" | "payments"; count: number } | null;
  /** Leaving during the contract; null: nothing is asked. */
  early: {
    how: "staff" | "free" | "amount" | "share";
    amount?: number | undefined;
    percent?: number | undefined;
  } | null;
  /** What makes it free, with proof. */
  reasons: string[];
}

export interface LeavingPayment {
  at: string;
  amount: number;
  /** Only the days up to the last one. */
  part: boolean;
}

/** One way to leave: after the notice, or when the contract ends. Amounts in the minor unit. */
export interface LeavingOption {
  how: "notice" | "contract";
  /** YYYY-MM-DD, in the business's time zone. */
  lastDay: string;
  endsAt: string;
  payments: LeavingPayment[];
  fee: number;
  total: number;
  /** Staff answer first. */
  needsStaff: boolean;
  bookings?: { title: string; startsAt: string }[] | undefined;
}

/**
 * Whether the payment provider has the last day. `pending`: it waits for approval; `unknown` and
 * `refused`: the host keeps asking for it; null: nothing was asked of it.
 */
export type AskedOfProvider = "sent" | "pending" | "unknown" | "refused" | null;

/** What `subscription.leaving` answers for one subscription. */
export interface SubscriptionLeaving {
  id: string;
  terms: LeavingTerms | null;
  /** Told of a new price: before this day (YYYY-MM-DD) they leave with no notice and no fee. */
  freeBefore?: string | null | undefined;
  committedUntil: string | null;
  stopsAt: string | null;
  startsAt: string | null;
  left: { payments: number; of: number | null } | null;
  options: LeavingOption[];
  charges: { title: string; amount: number }[];
  endsPause: boolean;
  leaving: {
    id: string;
    state: "asked" | "leaving";
    how: "notice" | "contract" | "date" | "stops";
    askedAt: string;
    lastDay: string | null;
    fee: number;
    freeReason: string | null;
    payments: LeavingPayment[];
    stayingCosts: number;
    why: string | null;
    proof: string | null;
    asked: AskedOfProvider;
  } | null;
  answered: { at: string; answer: string | null } | null;
}

/** Somebody waiting for staff's answer (`subscription.leavingRequests`). */
export interface LeavingRequest {
  id: string;
  subscriptionId: string;
  personId: string | null;
  personName: string | null;
  planTitle: string;
  currency: string;
  askedAt: string;
  freeReason: string | null;
  why: string | null;
  proof: string | null;
  lastDay: string | null;
  fee: number;
}

/** What `subscription.cancel` takes. The last three are staff's. */
export interface CancelInput {
  id: string;
  reason?: string;
  how?: "notice" | "contract";
  freeReason?: string;
  proof?: string;
  seen?: { lastDay: string; total: number };
  now?: boolean;
  endsOn?: string;
  leaveOutFee?: boolean;
}
export interface Cancelled {
  id: string;
  requested: true;
  state?: "asked" | "leaving" | "ended" | undefined;
  lastDay?: string | null | undefined;
  fee?: number | undefined;
  asked: AskedOfProvider;
}

/** "Mon 1 Mar 2027": a last day is said with its weekday. */
export const lastDayWords = (value: string | null | undefined) =>
  formatDay(value, { weekday: "short" });

const counted = (count: number, unit: "days" | "weeks" | "months" | "payments") => {
  const word = {
    days: "day",
    weeks: "week",
    months: "month",
    payments: t("gym.memberships.leaving.morePayment"),
  }[unit];
  return `${count} ${word}${count === 1 ? "" : "s"}`;
};

/** "2 weeks", "1 more payment"; null with no notice. */
export const noticeTerm = (terms: LeavingTerms | null): string | null =>
  terms?.notice ? counted(terms.notice.count, terms.notice.unit) : null;

/** "2 weeks' notice, from today"; null with none. */
export function noticeFromToday(terms: LeavingTerms | null): string | null {
  const { notice } = terms ?? {};
  if (!notice) return null;
  if (notice.unit === "payments") return counted(notice.count, "payments");
  const mark = notice.count === 1 ? "'s" : "'";
  return t("gym.memberships.leaving.noticeFromToday", {
    notice: `${counted(notice.count, notice.unit)}${mark}`,
  });
}

/** "2 weeks' notice", "1 more payment"; null with none. */
export function noticeWords(terms: LeavingTerms | null | undefined): string | null {
  const { notice } = terms ?? {};
  if (!notice) return null;
  if (notice.unit === "payments") return counted(notice.count, "payments");
  const mark = notice.count === 1 ? "'s" : "'";
  return t("gym.memberships.leaving.noticeOf", {
    notice: `${counted(notice.count, notice.unit)}${mark}`,
  });
}

/** Under a price with no length: "Cancel with 2 weeks' notice", "Cancel any time". */
export function cancelWords(terms: LeavingTerms | null): string {
  const notice = noticeWords(terms);
  if (!notice) return t("gym.memberships.plans.cancelAnyTime");
  return terms?.notice?.unit === "payments"
    ? t("gym.memberships.plans.cancelAfter", { notice })
    : t("gym.memberships.plans.cancelWith", { notice });
}

/**
 * The plan's price with no length, whose quote says the plan's notice: what its row says under it,
 * whichever price is chosen. Null: every price has a length.
 */
export function openPrice<P extends { id: string; unit: string; lengthUnit: string }>(
  prices: readonly P[],
): { id: string; once: boolean } | null {
  const open = prices.find((p) => p.lengthUnit === "none" && p.unit !== "once");
  return open ? { id: open.id, once: false } : null;
}

/** After a new price they were told of: they can leave free until its day. Null: not so. */
export const freeSays = (item: SubscriptionLeaving | undefined): string | null =>
  item?.freeBefore && item.options.length
    ? t("gym.memberships.leaving.freeBefore", { day: lastDayWords(item.freeBefore) })
    : null;

/** What the member's own page says beside Cancel: "To cancel, you give 2 weeks' notice." */
export function noticeSays(item: SubscriptionLeaving | undefined): string | null {
  if (!item?.options.length) return null;
  const free = freeSays(item);
  if (free) return free;
  const notice = noticeWords(item.terms);
  if (!notice) return null;
  return item.terms?.notice?.unit === "payments"
    ? t("gym.memberships.leaving.noticeSaysPayments", { notice })
    : t("gym.memberships.leaving.noticeSays", { notice });
}

/** What leaving during the contract takes: "$200.00", "Half of what's left"; null when nothing. */
export function earlyTerm(terms: LeavingTerms | null, currency: string): string | null {
  const { early } = terms ?? {};
  switch (early?.how) {
    case "amount":
      return formatMinor(early.amount ?? 0, currency);
    case "share":
      return early.percent === 50
        ? t("gym.memberships.leaving.half")
        : t("gym.memberships.leaving.share", { percent: early.percent ?? 0 });
    case "staff":
      return t("gym.memberships.leaving.askUs");
    case "free":
      return t("gym.memberships.leaving.nothing");
    default:
      return null;
  }
}

/** The terms before joining, a row each (`subscription.quote`'s `leaving`). */
export function termRows(
  terms: LeavingTerms | null,
  contract: boolean,
  currency: string,
): { label: string; value: string }[] {
  const notice = noticeTerm(terms);
  const early = contract ? earlyTerm(terms, currency) : null;
  return [
    ...(notice ? [{ label: t("gym.memberships.plans.previewNotice"), value: notice }] : []),
    ...(early ? [{ label: t("gym.memberships.plans.previewLeaving"), value: early }] : []),
  ];
}

/**
 * What joining ties them to, a row each, on the plan's page: the day it starts when that is not
 * today, the contract and whether it stops then, the notice, and what leaving early takes.
 */
export function joinRows(quote: {
  currency: string;
  startsOn: string | null;
  committedUntil: string | null;
  stopsAt: string | null;
  leaving: LeavingTerms | null;
}): { label: string; value: string }[] {
  const { committedUntil, stopsAt, startsOn, leaving, currency } = quote;
  const until = committedUntil ?? stopsAt;
  const reasons = committedUntil && leaving?.reasons.length ? leaving.reasons : null;
  return [
    ...(startsOn
      ? [{ label: t("gym.memberships.plans.starts"), value: lastDayWords(startsOn) }]
      : []),
    ...(until
      ? [
          {
            label: t("gym.memberships.plans.contract"),
            value: t(
              stopsAt
                ? "gym.memberships.plans.contractStops"
                : "gym.memberships.plans.contractToDay",
              { day: formatDay(until) },
            ),
          },
        ]
      : []),
    ...termRows(leaving, Boolean(committedUntil), currency),
    ...(reasons ? [{ label: t("gym.memberships.plans.freeIf"), value: reasons.join(", ") }] : []),
  ];
}

/** "4 of 10 payments left on your contract"; null outside one. */
export function contractLeftWords(item: SubscriptionLeaving | undefined): string | null {
  const left = item?.left;
  if (!left) return null;
  return left.of === null || left.of < left.payments
    ? t("gym.memberships.leaving.paymentsLeft", { count: left.payments })
    : t("gym.memberships.leaving.paymentsLeftOf", { count: left.payments, of: left.of });
}

export interface LeavingLine {
  key: string;
  label: string;
  note?: string;
  value: string;
  /** What it would be without the reason: drawn struck through before the value. */
  was?: string;
  strong?: boolean;
}

const DAY = 86_400_000;
/** More payments than this are said together, from the first to the last. */
const EACH = 8;

function paymentLines(
  payments: readonly LeavingPayment[],
  lastDay: string | null,
  money: (minor: number) => string,
): LeavingLine[] {
  const last = payments.at(-1);
  const alike = payments.filter((p) => !p.part);
  const [first] = alike;
  const together =
    first && alike.length > EACH && alike.every((p) => p.amount === first.amount) ? alike : null;
  const each = together ? payments.filter((p) => p.part) : payments;
  return [
    ...(together && first
      ? [
          {
            key: "together",
            label: t("gym.memberships.leaving.together", { count: together.length }),
            note: t("gym.memberships.leaving.fromTo", {
              from: formatDay(first.at),
              to: formatDay(together.at(-1)?.at),
            }),
            value: t("gym.memberships.leaving.eachOf", { amount: money(first.amount) }),
          },
        ]
      : []),
    ...each.map((p) => {
      const days =
        p.part && lastDay
          ? Math.max(1, Math.round((Date.parse(`${lastDay}T23:59:59Z`) - Date.parse(p.at)) / DAY))
          : 0;
      return {
        key: p.at,
        label: lastDayWords(p.at),
        ...(p === last && days
          ? {
              note: t(
                days === 1
                  ? "gym.memberships.leaving.lastPaymentDay"
                  : "gym.memberships.leaving.lastPaymentDays",
                { count: days },
              ),
            }
          : {}),
        value: money(p.amount),
      };
    }),
  ];
}

/** What the Cancel screen holds: which way out, and why. */
export interface CancelChoice {
  how: LeavingOption["how"];
  /** One of the reasons that make it free; null: something else. */
  freeReason: string | null;
}

export interface CancelPicture {
  option: LeavingOption;
  /** Under the heading: that a new price lets them leave free, "Your contract runs to Thu 4 Nov 2027", or the notice. */
  sub: string | null;
  lines: LeavingLine[];
  /** The reasons that make this way out free, when it costs something. */
  reasons: string[];
  /** What leaving costs without a reason: "$200.00", or that staff answer. */
  otherwise: string;
  /** Staff answer before it ends. */
  asks: boolean;
  /** The other way out: "End it on Thu 4 Nov 2027 instead, no fee". */
  instead: { how: LeavingOption["how"]; words: string } | null;
}

/** Everything the member reads before the button; null when there is no way out to show. */
export function cancelPicture(
  item: SubscriptionLeaving,
  currency: string,
  choice: CancelChoice,
): CancelPicture | null {
  const option = item.options.find((o) => o.how === choice.how) ?? item.options[0];
  if (!option) return null;
  const money = (minor: number) => formatMinor(minor, currency);
  const costs = option.fee > 0 || option.needsStaff;
  const reasons = costs ? (item.terms?.reasons ?? []) : [];
  const free = choice.freeReason !== null && reasons.includes(choice.freeReason);
  const total = option.total - (free ? option.fee : 0);
  const other = item.options.find((o) => o.how !== option.how);
  const lines: LeavingLine[] = [
    {
      key: "last",
      label: t("gym.memberships.leaving.yourLastDay"),
      value: lastDayWords(option.lastDay),
    },
    ...paymentLines(option.payments, option.lastDay, money),
    ...item.charges.map((charge, at) => ({
      key: `charge-${at}`,
      label: charge.title,
      value: money(charge.amount),
    })),
    ...(option.fee > 0
      ? [
          {
            key: "fee",
            label: t("gym.memberships.leaving.fee"),
            value: money(free ? 0 : option.fee),
            ...(free ? { was: money(option.fee) } : {}),
          },
        ]
      : []),
    {
      key: "total",
      label: t(
        total > 0 ? "gym.memberships.leaving.leftToPay" : "gym.memberships.leaving.nothingToPay",
      ),
      value: total > 0 ? money(total) : "",
      strong: true,
    },
  ];
  return {
    option,
    sub:
      freeSays(item) ??
      (item.committedUntil
        ? t("gym.memberships.leaving.contractTo", { day: lastDayWords(item.committedUntil) })
        : noticeFromToday(item.terms)),
    lines,
    reasons,
    otherwise: option.needsStaff ? t("gym.memberships.leaving.askUs") : money(option.fee),
    asks: free || option.needsStaff,
    instead: other
      ? {
          how: other.how,
          words: t(
            other.fee > 0 || other.needsStaff
              ? "gym.memberships.leaving.insteadSooner"
              : "gym.memberships.leaving.insteadNoFee",
            { day: lastDayWords(other.lastDay) },
          ),
        }
      : null,
  };
}

/** What cancelling the way they were shown asks the host. */
export function cancelInput(
  id: string,
  picture: CancelPicture,
  given: { freeReason: string | null; proof: string | null; why: string },
): CancelInput {
  const free = given.freeReason !== null && picture.reasons.includes(given.freeReason);
  return {
    id,
    how: picture.option.how,
    seen: { lastDay: picture.option.lastDay, total: picture.option.total },
    ...(given.why.trim() ? { reason: given.why.trim() } : {}),
    ...(free && given.freeReason ? { freeReason: given.freeReason } : {}),
    ...(free && given.proof ? { proof: given.proof } : {}),
  };
}

/** Whether the host refused because it no longer comes to what they were shown: read it again. */
export const figuresChanged = (error: unknown): boolean =>
  (error as { details?: { rule?: unknown } } | null)?.details?.rule === "figures_changed";

/** Once they are leaving, or asked to: a heading, what is still to pay, and what staying costs. */
export function leavingNow(
  item: SubscriptionLeaving | undefined,
  currency: string,
): { title: string; says: string | null; lines: LeavingLine[]; staying: string | null } | null {
  const leaving = item?.leaving;
  if (!leaving) return null;
  if (leaving.state === "asked") {
    return {
      title: t("gym.memberships.leaving.askedTitle"),
      says: t("gym.memberships.leaving.askedSays"),
      lines: [],
      staying: null,
    };
  }
  const money = (minor: number) => formatMinor(minor, currency);
  const day = lastDayWords(leaving.lastDay);
  // Until the provider has it, they are not told that it ends.
  const waits =
    leaving.asked === "pending"
      ? t("gym.memberships.leaving.notApproved", { day })
      : leaving.asked === "unknown" || leaving.asked === "refused"
        ? t("gym.memberships.leaving.notConfirmed", { day })
        : null;
  return {
    title: waits
      ? t("gym.memberships.leaving.askedTitle")
      : t("gym.memberships.leaving.endsTitle", { day }),
    says: waits ?? (leaving.payments.length ? null : t("gym.memberships.leaving.noMorePayments")),
    lines: [
      ...paymentLines(leaving.payments, leaving.lastDay, money),
      ...(leaving.fee > 0
        ? [{ key: "fee", label: t("gym.memberships.leaving.fee"), value: money(leaving.fee) }]
        : []),
    ],
    staying:
      leaving.stayingCosts > 0
        ? t("gym.memberships.leaving.stayingCosts", { amount: money(leaving.stayingCosts) })
        : null,
  };
}

/** What a member reads after staff said no; null when there is nothing. */
export const declinedWords = (item: SubscriptionLeaving | undefined): string | null =>
  item?.answered
    ? [t("gym.memberships.leaving.declined"), item.answered.answer].filter(Boolean).join(" ")
    : null;
