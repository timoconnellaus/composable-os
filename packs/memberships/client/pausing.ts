// Pausing a membership, as its screens say it (stage 162, ADR 2221): what a member reads before they
// pause, come back early or make it longer, and what they see while it is paused. The website, the
// phone app and staff's screens draw the same lines from here. Words only: the lengths allowed, the
// fee, the next payment and every rule are the host's (`subscription.pausing`), and it refuses a
// pause whose figures have changed since.
import { accountErrorWords, formatDay, formatMinor } from "@composable-os/client";
import { t } from "../messages/en.ts";
import { type LeavingLine, lastDayWords } from "./leaving.ts";

export type PauseUnit = "days" | "weeks" | "months";
export type PauseAsked = "sent" | "pending" | "unknown";

/** What a pause of some days comes to. Amounts in the minor unit, days as YYYY-MM-DD. */
export interface PauseFigures {
  backOn: string;
  until: string;
  length: number;
  fee: number;
  /** What of the fee is taken at usual payment dates inside it. */
  feeAt: { at: string; amount: number }[];
  nextPayment: { at: string; amount: number; fee: number };
  contractEndsOn: string | null;
  left: { length: number | null; times: number | null } | null;
}
/** One length they can choose; `count` null: a part of a week or a month. */
export type PauseLength = PauseFigures & { count: number | null };

export interface PauseRefusal {
  rule: string;
  message: string;
  liftsOn: string | null;
  owed: { amount: number; currency: string } | null;
}

/** What `subscription.pausing` answers for one subscription. */
export interface SubscriptionPausing {
  id: string;
  terms: {
    who: "members" | "ask" | "special" | "staff";
    allowed: boolean;
    unit: PauseUnit;
    min: number;
    max: number;
    step: number | null;
    most: { in: "year" | "rolling"; length: number | null; times: number | null } | null;
    noticeDays: number;
    fee: {
      how: "free" | "once" | "week" | "month" | "share";
      amount?: number | undefined;
      percent?: number | undefined;
      unit?: "weeks" | "months" | undefined;
    } | null;
    starts: "any" | "payment";
    notFirst: { unit: "weeks" | "months" | "contract"; count?: number | undefined } | null;
    adds: boolean;
  } | null;
  can: boolean;
  refusal: PauseRefusal | null;
  reasons: PauseReason[];
  canAsk: boolean;
  soonest: string;
  soonestWhy: string | null;
  latest: string;
  paymentDays: string[];
  startsOn: string;
  lengths: PauseLength[];
  chosen: (PauseFigures & { refusals: PauseRefusal[] }) | null;
  left: PauseFigures["left"];
  bookings: { title: string; startsAt: string }[];
  pause: {
    changeId: string;
    state: "planned" | "paused";
    startsOn: string;
    /** A suspension keeps it paused. */
    suspended: boolean;
    backOn: string | null;
    special: string | null;
    pastRules: { rules: string[]; reason: string } | null;
    asked: PauseAsked | "refused" | null;
    atEnd: PauseFigures | null;
    endNow: PauseFigures | null;
    canEnd: boolean;
    longer: PauseLength[];
  } | null;
  ask: {
    id: string;
    askedAt: string;
    special: string | null;
    why: string | null;
    proof: string | null;
    startsOn: string | null;
    backOn: string | null;
  } | null;
  answered: { at: string; answer: string | null } | null;
}

/** A special reason to pause for, given by staff. */
export interface PauseReason {
  id: string;
  name: string;
  longest: { unit: "weeks" | "months"; count: number } | null;
  free: boolean;
  proof: boolean;
}

/** What they were shown: refused when it is no longer so. */
export interface SeenPause {
  backOn?: string;
  fee: number;
  nextPayment: number;
}
/** Staff going past the rules they were shown, and why. */
export interface PauseAnyway {
  rules: string[];
  reason: string;
}
/** What `subscription.pause` takes. All after `seen` is staff's. */
export interface PauseInput {
  id: string;
  startsOn?: string;
  backOn?: string;
  seen?: SeenPause;
  reason?: string;
  special?: string;
  noEnd?: boolean;
  free?: boolean;
  anyway?: PauseAnyway;
}
export interface PauseUntilInput {
  id: string;
  backOn?: string;
  seen?: SeenPause;
  noEnd?: boolean;
  anyway?: PauseAnyway;
}
export interface PauseAskInput {
  id: string;
  special?: string;
  why?: string;
  proof?: string;
  startsOn?: string;
  backOn?: string;
  takeBack?: boolean;
}
/** Somebody waiting for staff's answer (`subscription.pauseAsks`). */
export interface PauseAsk {
  id: string;
  subscriptionId: string;
  personId: string | null;
  personName: string | null;
  planTitle: string;
  currency: string;
  askedAt: string;
  special: string | null;
  why: string | null;
  proof: string | null;
  startsOn: string | null;
  backOn: string | null;
  /** It is paused already, and they ask for longer. */
  longer: boolean;
}
export interface PauseAnswerInput {
  id: string;
  allow: boolean;
  startsOn?: string;
  backOn?: string;
  noEnd?: boolean;
  free?: boolean;
  answer?: string;
  anyway?: PauseAnyway;
}

const LENGTHS = {
  days: ["gym.memberships.pausing.day", "gym.memberships.pausing.days"],
  weeks: ["gym.memberships.pausing.week", "gym.memberships.pausing.weeks"],
  months: ["gym.memberships.pausing.month", "gym.memberships.pausing.months"],
} as const;

/** "1 week", "8 weeks", "2 months". */
export const pauseLength = (count: number, unit: PauseUnit): string =>
  t(LENGTHS[unit][count === 1 ? 0 : 1], { count });

/** A length as the stepper says it: "3 weeks"; the day they are back when it is a part of one. */
export const lengthSays = (of: PauseLength, unit: PauseUnit): string =>
  of.count === null
    ? t("gym.memberships.pausing.until", { day: lastDayWords(of.backOn) })
    : pauseLength(of.count, unit);

type Terms = NonNullable<SubscriptionPausing["terms"]>;

/**
 * "5 of 8 weeks left this year", "1 of 2 pauses left this year"; null with no limit. `after`: once
 * the pause on the screen is taken. `offer`: beside a plan that isn't paused, where weeks alone
 * don't say weeks of what.
 */
export function pauseLeft(
  terms: Terms | null,
  left: PauseFigures["left"],
  at: "now" | "after" | "offer" = "now",
): string | null {
  const { most } = terms ?? {};
  if (!terms || !most || !left) return null;
  const words =
    most.length !== null && left.length !== null
      ? t("gym.memberships.pausing.leftOf", {
          left: left.length,
          length: pauseLength(most.length, terms.unit),
        })
      : most.times !== null && left.times !== null
        ? t(
            most.times === 1
              ? "gym.memberships.pausing.leftPause"
              : "gym.memberships.pausing.leftPauses",
            { left: left.times, count: most.times },
          )
        : null;
  if (!words) return null;
  const when = t(
    most.in === "rolling"
      ? "gym.memberships.pausing.inTwelveMonths"
      : "gym.memberships.pausing.thisYear",
  );
  if (at === "after") return t("gym.memberships.pausing.leftAfter", { words, when });
  return at === "offer" && most.length !== null
    ? t("gym.memberships.pausing.leftOffer", { words, when })
    : t("gym.memberships.pausing.leftNow", { words, when });
}

/** What a pause costs, before its length is chosen: "$5.00 a week"; null when it is free. */
export function pauseFeeRate(terms: Terms | null, currency: string): string | null {
  const { fee } = terms ?? {};
  switch (fee?.how) {
    case "once":
      return t("gym.memberships.pausing.feeOnce", {
        amount: formatMinor(fee.amount ?? 0, currency),
      });
    case "week":
      return t("gym.memberships.pausing.feeWeek", {
        amount: formatMinor(fee.amount ?? 0, currency),
      });
    case "month":
      return t("gym.memberships.pausing.feeMonth", {
        amount: formatMinor(fee.amount ?? 0, currency),
      });
    case "share":
      return t("gym.memberships.pausing.feeShare", { percent: fee.percent ?? 0 });
    default:
      return null;
  }
}

/** What some days come to, a line each: back on, the fee, the next payment, the contract's end. */
export function pauseLines(
  item: SubscriptionPausing,
  of: PauseFigures,
  currency: string,
  options: { from?: string; back?: "now" } = {},
): LeavingLine[] {
  const { terms } = item;
  const money = (minor: number) => formatMinor(minor, currency);
  const rate = of.fee > 0 ? pauseFeeRate(terms, currency) : null;
  const counted = terms?.fee?.how === "week" || terms?.fee?.how === "month";
  const count = terms ? Math.ceil(of.length - 0.001) : 0;
  const { from } = options;
  // A payment still comes before one planned for later: this is not their next.
  const later = from !== undefined && item.paymentDays.some((d) => d < from && d >= item.soonest);
  return [
    ...(from
      ? [
          {
            key: "from",
            label: t("gym.memberships.pausing.from"),
            value: lastDayWords(from),
          },
        ]
      : []),
    ...(options.back === "now"
      ? []
      : [
          {
            key: "back",
            label: t("gym.memberships.pausing.backOn"),
            value: lastDayWords(of.backOn),
          },
        ]),
    ...(of.fee > 0 || terms?.fee
      ? [
          {
            key: "fee",
            label: t("gym.memberships.pausing.cost"),
            ...(rate
              ? {
                  note:
                    counted && terms?.unit !== "days"
                      ? `${rate}, ${pauseLength(count, terms?.unit ?? "weeks")}`
                      : rate,
                }
              : {}),
            value: of.fee > 0 ? money(of.fee) : t("gym.memberships.pausing.free"),
          },
        ]
      : []),
    ...of.feeAt.map((part) => ({
      key: `fee-${part.at}`,
      label: t("gym.memberships.pausing.takenOn", { day: lastDayWords(part.at) }),
      value: money(part.amount),
    })),
    {
      key: "next",
      label: t(
        options.back === "now"
          ? "gym.memberships.pausing.today"
          : later
            ? "gym.memberships.pausing.paymentBack"
            : "gym.memberships.nextPayment",
      ),
      ...(of.nextPayment.fee > 0
        ? {
            note: t("gym.memberships.pausing.withFee", { amount: money(of.nextPayment.fee) }),
          }
        : {}),
      value:
        options.back === "now"
          ? money(of.nextPayment.amount)
          : t("gym.memberships.pausing.dayAmount", {
              day: lastDayWords(of.nextPayment.at),
              amount: money(of.nextPayment.amount),
            }),
      strong: true,
    },
    ...(of.contractEndsOn
      ? [
          {
            key: "contract",
            label: t("gym.memberships.pausing.contract"),
            value: lastDayWords(of.contractEndsOn),
          },
        ]
      : []),
  ];
}

/** The bookings a pause of these days cancels, by name and day. */
export const pausedBookings = (item: SubscriptionPausing, until: string): string[] =>
  item.bookings
    .filter((b) => Date.parse(b.startsAt) < Date.parse(until))
    .map((b) =>
      [b.title, formatDay(b.startsAt, { weekday: "short", year: false })]
        .filter(Boolean)
        .join(", "),
    );

export const seenPause = (of: PauseFigures): SeenPause => ({
  backOn: of.backOn,
  fee: of.fee,
  nextPayment: of.nextPayment.amount,
});

/** What pausing for the length they were shown asks the host. */
export const pauseInput = (item: SubscriptionPausing, of: PauseFigures): PauseInput => ({
  id: item.id,
  startsOn: item.startsOn,
  backOn: of.backOn,
  seen: seenPause(of),
});

/** What the member's own page offers about pausing. */
export interface PauseOffer {
  /** They can choose days and pause. */
  pause: boolean;
  /** They can ask staff. */
  ask: boolean;
  /** Why not now, and when that lifts. */
  says: string | null;
  /** The button that pays what is owed first: "Pay $64.00"; null when nothing is. */
  pay: string | null;
}

/** Null: nothing about pausing is shown (a plan only staff pause, or one that is ending). */
export function pauseOffer(item: SubscriptionPausing | undefined): PauseOffer | null {
  if (!item?.terms || item.pause || item.ask) return null;
  if (item.terms.who === "staff") return null;
  const { refusal } = item;
  // Leaving, a change of plan and one not started say so for themselves.
  const says = refusal && /^(?:pause_|no_pause$)/.test(refusal.rule) ? refusal : null;
  const started = says?.rule !== "pause_not_started";
  // A plan where staff agree to every pause is asked, not refused.
  const told = says && started && !(item.canAsk && says.rule === "pause_staff") ? says : null;
  if (!item.can && !item.canAsk && !told) return null;
  return {
    pause: item.can,
    ask: item.canAsk,
    says: told?.message ?? null,
    pay: told?.owed
      ? t("gym.memberships.pausing.payFirst", {
          amount: formatMinor(told.owed.amount, told.owed.currency),
        })
      : null,
  };
}

/** While it is paused, planned or asked for: a heading, what follows from it, and the lines. */
export function pausingNow(
  item: SubscriptionPausing | undefined,
  currency: string,
): { title: string; says: string[]; lines: LeavingLine[] } | null {
  if (!item) return null;
  const { pause, ask } = item;
  if (!pause) {
    return ask
      ? {
          title: t("gym.memberships.pausing.askedTitle"),
          says: [t("gym.memberships.pausing.askedSays")],
          lines: [],
        }
      : null;
  }
  const back = pause.backOn ? lastDayWords(pause.backOn) : null;
  const paused = pause.state === "paused";
  const sure =
    pause.asked === "pending"
      ? t("gym.memberships.pausing.notApproved")
      : pause.asked === "unknown" || pause.asked === "refused"
        ? t("gym.memberships.pausing.notConfirmed")
        : null;
  // Their payments start again with the end of it, which their warnings say.
  if (pause.suspended) {
    return { title: t("gym.memberships.pausing.suspended"), says: [], lines: [] };
  }
  return {
    title: paused
      ? back
        ? t("gym.memberships.pausing.pausedUntil", { day: back })
        : t("gym.memberships.pausing.pausedOpen")
      : back
        ? t("gym.memberships.pausing.planned", { from: lastDayWords(pause.startsOn), day: back })
        : t("gym.memberships.pausing.plannedOpen", { from: lastDayWords(pause.startsOn) }),
    says: [
      sure,
      paused ? t("gym.memberships.pausing.whilePaused") : null,
      ask ? t("gym.memberships.pausing.askedLonger") : null,
    ].filter((s) => s !== null),
    lines: pause.atEnd ? pauseLines(item, pause.atEnd, currency) : [],
  };
}

/** What is left of the yearly limit, on the membership itself: once they can pause, or have. */
export function pauseLeftNow(item: SubscriptionPausing | undefined): string | null {
  if (!item || !(item.pause || item.can)) return null;
  // A pause they are in, or have planned, is used already: what is left is beside it.
  const left = item.pause?.atEnd ? item.pause.atEnd.left : item.left;
  return pauseLeft(item.terms, left, item.pause ? "now" : "offer");
}

/** What a member reads after staff said no; null when there is nothing. */
export const pauseDeclined = (item: SubscriptionPausing | undefined): string | null =>
  item?.answered && !item.pause
    ? [t("gym.memberships.pausing.declined"), item.answered.answer].filter(Boolean).join(" ")
    : null;

/** Under a special reason: "Up to 3 months, free, with a photo of the proof". */
export const reasonSays = (reason: PauseReason): string =>
  [
    reason.longest
      ? t("gym.memberships.pausing.upTo", {
          length: pauseLength(reason.longest.count, reason.longest.unit),
        })
      : null,
    reason.free ? t("gym.memberships.pausing.reasonFree") : null,
    reason.proof ? t("gym.memberships.pausing.reasonProof") : null,
  ]
    .filter(Boolean)
    .join(", ");

type Refused = { message?: unknown; details?: { rule?: unknown } } | null;

/** Whether the host says why in a sentence of its own: a rule of the plan's. */
const RULE =
  /^(?:pause_|no_pause$|pause$|paused_already$|not_paused$|ending$|suspended$|proof$|special$)/;

/** What to say when the host refused: its own sentence for a rule, else that it did not work. */
export function pauseErrorWords(error: unknown): string {
  const { message, details } = (error as Refused) ?? {};
  const rule = String(details?.rule ?? "");
  if (rule === "figures_changed") return t("gym.memberships.leaving.figuresChanged");
  if (typeof message === "string" && message && RULE.test(rule)) {
    return /[.!?]$/.test(message) ? message : `${message}.`;
  }
  return accountErrorWords(error);
}

/** The plan's rule a refused pause broke, which staff may go past; null: something else. */
export function pauseRule(error: unknown): string | null {
  const rule = String((error as Refused)?.details?.rule ?? "");
  return /^(?:no_pause$|pause_(?!staff$|asked$|not_))/.test(rule) ? rule : null;
}
