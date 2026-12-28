// What a one to one's own rules say (stage 174, ADRs 2340 to 2345), as the business sets them on
// it: what cancelling costs in up to three steps, until when it can be moved, a price for two, a
// session on the business when it cancels late, reviews every few weeks; and where to meet by video,
// which only somebody booked is given, shortly before. The host applies every one; nothing here
// works anything out.
import type { CancelRuleSpec, FieldSpec, GivesSpec, WindowBound } from "@composable-os/sdk";

/** What a cancel costs from a step on. */
const COSTS = [
  { value: "uses", label: "Uses the session" },
  { value: "share", label: "Costs a share of the price" },
  { value: "amount", label: "Costs a set amount" },
  { value: "no", label: "Can only be moved" },
];

// Each decides what people are charged or refused: a person's to change.
const byPerson = { personApproves: true } as const;
const minutesBefore = { type: "number", min: 0, max: 10_080, ...byPerson } as const;
const daysBefore = { type: "number", min: 0, max: 7, step: 1, ...byPerson } as const;
const clock = {
  type: "number",
  format: "timeOfDay",
  min: 0,
  max: 1_439,
  step: 1,
  ...byPerson,
} as const;
const costs = { type: "select", options: COSTS, ...byPerson } as const;
const share = { type: "number", min: 1, max: 100, step: 1, ...byPerson } as const;
const amount = { type: "currency", ...byPerson } as const;

/** A formula: the days counted back, which only a clock time has. */
const daysNow = (label: string, at: string, days: string): FieldSpec => ({
  type: "formula",
  label,
  expression: `if(isBlank(${at}), 0, coalesce(${days}, 1))`,
});
/** A formula: the minutes before, which a clock time has none of. */
const minutesNow = (label: string, at: string, minutes: string): FieldSpec => ({
  type: "formula",
  label,
  expression: `if(isBlank(${at}), ${minutes}, 0)`,
});

/** One later step: when it begins, and what a cancel costs from then on. */
const step = <N extends "step2" | "step3">(name: N, word: string) =>
  ({
    [`${name}Minutes`]: {
      ...minutesBefore,
      label: `Cancelling, ${word} step: from (minutes before)`,
      description: "Empty, with no clock time either: there is no such step.",
    },
    [`${name}Days`]: {
      ...daysBefore,
      label: `Cancelling, ${word} step: days before, with a clock time`,
    },
    [`${name}At`]: {
      ...clock,
      label: `Cancelling, ${word} step: from a clock time`,
      description: "In place of so long before: 1,020 is 5:00 pm. In minutes after midnight.",
    },
    [`${name}Costs`]: { ...costs, label: `Cancelling, ${word} step: what it costs` },
    [`${name}Share`]: { ...share, label: `Cancelling, ${word} step: share of the price (percent)` },
    [`${name}Amount`]: { ...amount, label: `Cancelling, ${word} step: set amount` },
    [`${name}DaysNow`]: daysNow(`Cancelling, ${word} step: days`, `${name}At`, `${name}Days`),
    [`${name}MinutesNow`]: minutesNow(
      `Cancelling, ${word} step: minutes`,
      `${name}At`,
      `${name}Minutes`,
    ),
  }) as Record<
    | `${N}Minutes`
    | `${N}Days`
    | `${N}At`
    | `${N}Costs`
    | `${N}Share`
    | `${N}Amount`
    | `${N}DaysNow`
    | `${N}MinutesNow`,
    FieldSpec
  >;

/** The price each of two people pays, on a one to one and on each of its other lengths. */
export const PAIR_PRICE = {
  type: "currency",
  label: "Price each, for two",
  description: "What each of two people pays when they come together. Empty: the same as for one.",
  personApproves: true,
  byLocation: true,
} as const satisfies FieldSpec;

/** A one to one's own rules, beside `lateMinutes`: empty, each is as it was before. */
export const oneToOneRuleFields = {
  // Free until so long before, or until a clock time so many days before.
  lateDays: {
    ...daysBefore,
    label: "Free to cancel until: days before, with a clock time",
    description: "1 is the day before. Read only with a clock time; empty then, 1.",
  },
  lateAt: {
    ...clock,
    label: "Free to cancel until: a clock time",
    description:
      "In place of so long before: 1,020 is 5:00 pm the day before. In minutes after midnight.",
  },
  lateCosts: {
    ...costs,
    label: "Cancelling after that",
    description: "What a cancel costs once it is not free. Empty: it uses the session.",
  },
  lateShare: { ...share, label: "Cancelling after that: share of the price (percent)" },
  lateAmount: { ...amount, label: "Cancelling after that: set amount" },
  ...step("step2", "second"),
  ...step("step3", "third"),
  moveMinutes: {
    ...minutesBefore,
    label: "Moving is free until (minutes before)",
    description: "Empty: for as long as cancelling is free.",
  },
  lateDaysNow: daysNow("Free to cancel until: days", "lateAt", "lateDays"),
  // Empty but for a clock time: the rules then read `lateMinutes`, which can differ by location.
  lateMinutesNow: minutesNow("Free to cancel until: minutes", "lateAt", "null"),
  moveDaysNow: {
    type: "formula",
    label: "Moving is free until: days",
    expression: "if(isBlank(lateAt) or not isBlank(moveMinutes), 0, coalesce(lateDays, 1))",
  },
  moveAtNow: {
    type: "formula",
    label: "Moving is free until: clock time",
    expression: "if(isBlank(moveMinutes), lateAt, null)",
  },
  moveMinutesNow: {
    type: "formula",
    label: "Moving is free until: minutes",
    expression: "if(isBlank(moveMinutes), if(isBlank(lateAt), null, 0), moveMinutes)",
  },
  freeOnUs: {
    type: "boolean",
    label: "Add a free one when we cancel late",
    description:
      "When the {term:business} cancels one once it was too late to cancel it for free, the " +
      "client gets a free one as well as the session back.",
    default: false,
    personApproves: true,
  },
  forTwo: {
    type: "select",
    label: "For two people",
    description: "Whether somebody may bring a second person, or must.",
    options: [
      { value: "no", label: "No" },
      { value: "may", label: "They can bring someone" },
      { value: "only", label: "Only for two" },
    ],
    default: "no",
    personApproves: true,
  },
  pairPrice: PAIR_PRICE,
  pairSplit: {
    type: "boolean",
    label: "Each of two can pay half",
    description: "The one who books pays their own part, and the other pays when they come.",
    default: false,
    personApproves: true,
  },
  pairOnly: {
    type: "formula",
    label: "Only for two people",
    expression: 'coalesce(forTwo, "no") = "only"',
  },
  coachWeekly: {
    type: "boolean",
    label: "{Term:staffmembers} can hold the same time every week",
    description: "A {term:staffmember} may keep a client the same time every week.",
    default: true,
    personApproves: true,
  },
  reviewWeeks: {
    type: "number",
    label: "Regular review: every (weeks)",
    description:
      "People on the plans chosen are due one this often, and see when. Empty: it is not a review.",
    min: 1,
    max: 104,
    step: 1,
    personApproves: true,
  },
} as const satisfies Record<string, FieldSpec>;

const SERVICE_AT = (field: string, setting?: string) => ({
  field: `service.${field}`,
  ...(setting ? { setting } : {}),
});

/** `first` while it has a value, else the minutes at the one's location, else the business's. */
const lateMinutes = (first: string) => ({
  first: `service.${first}`,
  ...SERVICE_AT("lateMinutes", "appointmentLateMinutes"),
});

/**
 * Until when a cancel is free. Counted from the appointment's anchor (ADR 0764): its own start, or,
 * once moved, the start of the one it replaced, so a move never makes a late cancel in time again.
 */
export const oneToOneLateFrom = {
  at: "lateAnchor",
  daysBefore: SERVICE_AT("lateDaysNow"),
  atMinute: SERVICE_AT("lateAt"),
  minutesBefore: lateMinutes("lateMinutesNow"),
  zone: "timezone",
} satisfies WindowBound;

/** Until when its client may move it. */
export const oneToOneMoveUntil = {
  at: "lateAnchor",
  daysBefore: SERVICE_AT("moveDaysNow"),
  atMinute: SERVICE_AT("moveAtNow"),
  minutesBefore: lateMinutes("moveMinutesNow"),
  zone: "timezone",
} satisfies WindowBound;

const laterStep = (name: "step2" | "step3") => ({
  from: {
    at: "lateAnchor",
    daysBefore: SERVICE_AT(`${name}DaysNow`),
    atMinute: SERVICE_AT(`${name}At`),
    minutesBefore: SERVICE_AT(`${name}MinutesNow`),
    zone: "timezone",
  },
  costs: SERVICE_AT(`${name}Costs`),
  share: SERVICE_AT(`${name}Share`),
  amount: SERVICE_AT(`${name}Amount`),
});

/**
 * What cancelling a one to one costs (ADR 2340). Not turning up keeps the session, as it always
 * did, and staff may give it back: a fee for that is a class's alone.
 */
export const oneToOneCancelRule = {
  cancelled: "cancelled",
  late: "late_cancelled",
  back: { late: "excused" },
  starts: "startsAt",
  ends: "endsAt",
  zone: "timezone",
  title: "service.title",
  // What it cost when it was booked; for one a pass paid, what its length costs on its own.
  price: ["amount", "lengthOption.price", "service.price"],
  returnsTo: "payment",
  steps: [
    {
      from: oneToOneLateFrom,
      costs: SERVICE_AT("lateCosts"),
      share: SERVICE_AT("lateShare"),
      amount: SERVICE_AT("lateAmount"),
    },
    laterStep("step2"),
    laterStep("step3"),
  ],
} satisfies CancelRuleSpec;

/** How long before one by video its link is shown. */
export const LINK_MINUTES = 15;

/** Where to meet by video: the coach's own link, else the one to one's (ADR 2141). */
export const oneToOneGives = {
  videoLink: {
    value: ["staffMember.videoLink", "service.videoLink"],
    live: ["booked"],
    opens: { at: "startsAt", minutesBefore: LINK_MINUTES },
    closes: "endsAt",
  },
} satisfies GivesSpec;

/** What an appointment keeps of a second person, a stand-in, and who is paid. */
export const oneToOneExtraFields = {
  secondPerson: {
    type: "relation",
    label: "Second person",
    to: "person",
    readOnly: true,
    description: "Who comes with them, when it is somebody the {term:business} knows.",
  },
  secondName: {
    type: "text",
    label: "Second person's name",
    readOnly: true,
    description: "Who comes with them, when it is somebody else.",
  },
  secondOwes: {
    type: "currency",
    label: "Second person to pay",
    readOnly: true,
    description: "The second person's part, paid when they come. Empty: the first pays for both.",
  },
  secondPaidAt: {
    type: "datetime",
    label: "Second person paid on",
    readOnly: true,
  },
  direct: {
    type: "boolean",
    label: "Paid straight to the {term:staffmember}",
    readOnly: true,
    description: "The client pays the {term:staffmember}, not the {term:business}.",
  },
  weekly: {
    type: "relation",
    label: "Same time every week",
    to: "bookings.weeklytime",
    readOnly: true,
    description: "The weekly time that booked it.",
  },
  cover: {
    type: "select",
    label: "Stand-in",
    readOnly: true,
    options: [
      { value: "stand_in", label: "Someone else takes it" },
      { value: "asked", label: "Nobody can, they were told" },
    ],
  },
  coverFor: {
    type: "relation",
    label: "Standing in for",
    to: "bookings.staffmember",
    readOnly: true,
  },
  coverClosed: {
    type: "formula",
    label: "No stand-in",
    expression: "isBlank(cover)",
  },
} as const satisfies Record<string, FieldSpec>;

/** Who else comes, what is still theirs to pay, and who is paid: what a move carries with it. */
export const secondKept = (v: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(
    ["secondPerson", "secondName", "secondOwes", "secondPaidAt", "direct"].flatMap((field) =>
      v[field] === null || v[field] === undefined || v[field] === false || v[field] === ""
        ? []
        : [[field, v[field]]],
    ),
  );
