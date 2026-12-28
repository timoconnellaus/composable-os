// What cancelling a class late and not turning up cost (stage 164, ADRs 2240 to 2242), as the
// business sets it: the declaration the host applies, its settings and a class type's own values.
// Fees and stops start off. The host works out every cost, count and stop; nothing here does.
import {
  type CancelRuleSpec,
  type FieldSpec,
  FREE_YEARS,
  type WindowBound,
} from "@composable-os/sdk";
import { GIVEN_AWAY, NO_SHOW_GIVEN } from "./on-the-day.ts";

/** The most one missed class may cost, in the business's currency (a guess, to catch a typo). */
export const MISS_FEE_MOST = 1_000;

/**
 * Until when a cancel is free: this many minutes before, or, for an early class, a clock time the
 * night before. A class type with its own time before keeps it for its early classes too.
 */
export const lateFrom = {
  at: "class.startsAt",
  minutesBefore: { field: "class.classType.lateMinutes", setting: "lateMinutes" },
  nightBefore: {
    startsBefore: {
      field: "class.classType.nightBeforeMinute",
      setting: "nightBeforeMinute",
    },
    at: { field: "class.classType.nightCutoffMinute", setting: "nightCutoffMinute" },
    unless: "class.classType.lateMinutes",
  },
  zone: "class.timezone",
} satisfies WindowBound;

/** The same for a booking: one moved in from the waitlist late may have longer (ADR 2253). */
export const bookingLateFrom = { ...lateFrom, orLater: "freeUntil" } satisfies WindowBound;

/** What a class booking costs from then on. Another kind of booking declares its own steps. */
export const classCancelRule = {
  cancelled: "cancelled",
  late: "late_cancelled",
  missed: "no_show",
  back: { late: "excused", missed: "no_show_excused" },
  // Their place was given away before the start, where the business counts that (ADR 2331).
  gone: { state: NO_SHOW_GIVEN, back: GIVEN_AWAY },
  starts: "class.startsAt",
  ends: "class.endsAt",
  zone: "class.timezone",
  title: "class.title",
  steps: [
    {
      from: bookingLateFrom,
      costs: { field: "class.classType.afterFree", setting: "afterFree" },
      paidCosts: { setting: "payPerClassAfterFree" },
      fee: { field: "class.classType.lateFee", setting: "lateFee" },
      credit: { setting: "payPerClassCredit" },
    },
  ],
  missedFee: { field: "class.classType.noShowFee", setting: "noShowFee" },
  feeFor: { setting: "feesFor", holders: ["memberships.membership"] },
  free: { count: "freeMisses", each: "freeMissesEach", year: "freeYearStarts" },
  tooMany: {
    most: "missedMost",
    days: "missedDays",
    stopDays: "missedHoldDays",
    cancels: "missedCancels",
    sameDay: "missedSameDay",
  },
  givesBack: "exemptGivesBack",
} satisfies CancelRuleSpec;

const AFTER_FREE = [
  { value: "uses", label: "Uses the class" },
  { value: "no", label: "Can't be cancelled" },
];

const timeOfDay = { type: "number", format: "timeOfDay", min: 0, max: 1_439, step: 1 } as const;
const fee = { type: "number", min: 0, max: MISS_FEE_MOST, step: 0.01 } as const;
// Each decides what people are charged or refused: a person's to change.
const byPerson = { personApproves: true } as const;

/** A class type's own values, each empty until it differs from the business's setting. */
export const classTypeCancelFields = {
  nightBeforeMinute: {
    ...timeOfDay,
    ...byPerson,
    label: "Night before: classes starting before",
    description:
      "Its classes starting before this time are free to cancel until a time the night before. In " +
      "minutes after midnight (600 is 10:00 am). Empty: the organisation's setting.",
  },
  nightCutoffMinute: {
    ...timeOfDay,
    ...byPerson,
    label: "Night before: free until",
    description:
      "The time the night before, in minutes after midnight (1,260 is 9:00 pm). Empty: the " +
      "organisation's setting.",
  },
  afterFree: {
    type: "select",
    ...byPerson,
    label: "Cancelling after that",
    description:
      "Whether {term:customers} may still cancel its classes late. Staff always can. Empty: the " +
      "organisation's setting.",
    options: AFTER_FREE,
  },
  lateFee: {
    ...fee,
    ...byPerson,
    label: "Late cancel fee",
    description:
      "What a late cancel costs on top of the class, on the next payment. Empty: the " +
      "organisation's setting; 0: nothing.",
  },
  noShowFee: {
    ...fee,
    ...byPerson,
    label: "No-show fee",
    description:
      "What not turning up costs on top of the class, on the next payment. Empty: the " +
      "organisation's setting; 0: nothing.",
  },
} as const satisfies Record<string, FieldSpec>;

/** The business's settings beside `lateMinutes`. */
export const cancelSettings = {
  nightBeforeMinute: {
    ...timeOfDay,
    ...byPerson,
    label: "Night before: classes starting before (minutes after midnight)",
    description:
      "Classes starting before this time are free to cancel until a time the night before, in " +
      "place of so long before. Empty: every class has the time before.",
  },
  nightCutoffMinute: {
    ...timeOfDay,
    ...byPerson,
    label: "Night before: free until (minutes after midnight)",
    description: "The time the night before (1,260 is 9:00 pm), by the class's own clock.",
  },
  afterFree: {
    type: "select",
    ...byPerson,
    label: "Cancelling after that",
    description:
      "Whether {term:customers} may still cancel late, which uses the class, or can't cancel any " +
      "more. Staff always can.",
    options: AFTER_FREE,
    default: "uses",
  },
  payPerClassAfterFree: {
    type: "select",
    ...byPerson,
    label: "Paying per class: cancelling after that",
    description: "For a class paid for on its own. Empty: the same as everyone.",
    options: AFTER_FREE,
  },
  payPerClassCredit: {
    type: "number",
    ...byPerson,
    label: "Paying per class: comes back as credit (percent)",
    description:
      "How much of the price of a class paid for on its own comes back as credit after a late " +
      "cancel. Empty: none.",
    min: 0,
    max: 100,
    step: 1,
  },
  lateFee: {
    ...fee,
    ...byPerson,
    label: "Late cancel fee",
    description:
      "What a late cancel costs on top of the class, on the next payment, in the organisation's " +
      "currency. Empty: no fee. The law limits this fee: check with a lawyer first.",
  },
  noShowFee: {
    ...fee,
    ...byPerson,
    label: "No-show fee",
    description:
      "What not turning up costs on top of the class, on the next payment, in the organisation's " +
      "currency. Empty: no fee. The law limits this fee: check with a lawyer first.",
  },
  feesFor: {
    type: "select",
    ...byPerson,
    label: "Fees are for",
    description: "Whether someone who booked with a pass pays a fee too, or only loses the class.",
    options: [
      { value: "everyone", label: "Everyone" },
      { value: "memberships", label: "People on a membership" },
    ],
    default: "everyone",
  },
  freeMisses: {
    type: "number",
    ...byPerson,
    label: "Free ones a year",
    description:
      "How many late cancels and no-shows a year cost nothing, the class given back too. Empty: " +
      "one once there is a fee, else none.",
    min: 0,
    max: 50,
    step: 1,
  },
  freeMissesEach: {
    type: "boolean",
    ...byPerson,
    label: "Free ones: late cancels and no-shows apart",
    description: "Whether late cancels and no-shows each have that many, or share them.",
    default: false,
  },
  freeYearStarts: {
    type: "select",
    ...byPerson,
    label: "Free ones: the year starts",
    options: FREE_YEARS.map((year) => ({ ...year })),
    default: "jan",
  },
  missedMost: {
    type: "number",
    ...byPerson,
    label: "Too many: how many",
    description:
      "This many late cancels and no-shows stops a {term:customer} booking ahead for a while. " +
      "Empty: never.",
    min: 1,
    max: 50,
    step: 1,
  },
  missedDays: {
    type: "number",
    ...byPerson,
    label: "Too many: in how many days",
    default: 30,
    min: 1,
    max: 365,
    step: 1,
  },
  missedHoldDays: {
    type: "number",
    ...byPerson,
    label: "Too many: days without booking ahead",
    default: 7,
    min: 1,
    max: 365,
    step: 1,
  },
  missedCancels: {
    type: "boolean",
    ...byPerson,
    label: "Too many: cancel what they have booked",
    description: "Whether what they have booked in those days is cancelled too.",
    default: false,
  },
  missedSameDay: {
    type: "boolean",
    ...byPerson,
    label: "Too many: a free place on the day",
    description: "Whether they may still book a class that starts the same day.",
    default: true,
  },
  // What isn't their doing never costs them: on for a business already running too.
  exemptGivesBack: {
    type: "boolean",
    ...byPerson,
    label: "Give the class back when it doesn't count",
    description:
      "Whether the class comes back when a late cancel isn't their doing: someone else took the " +
      "place, it came from the waitlist after cancelling closed (with no time of its own to cancel " +
      "for free), or the class was changed.",
    default: true,
  },
} as const;
