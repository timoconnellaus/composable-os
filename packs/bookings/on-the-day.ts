// The day of a class (stage 173, ADRs 2330 to 2336), as the business sets it: when checking in opens
// and closes, giving away the place of somebody who has not come, a class with too few people, so
// many places for each coach, places kept for staff, and classes people just turn up to. The host
// does each at its moment and holds every rule; this file says where each choice is kept. The
// tools are in on-the-day-tools.ts.
import type {
  CapacityKeepsSpec,
  CheckInCloses,
  FieldManifest,
  ObjectSpec,
  TimedMove,
  WindowBound,
} from "@composable-os/sdk";

/** The states of a booking whose place went to someone else because they had not come. */
export const GIVEN_AWAY = "given_away";
export const NO_SHOW_GIVEN = "no_show_given";

export const GIVEN_AWAY_STATES = [
  { value: GIVEN_AWAY, label: "Place given away" },
  { value: NO_SHOW_GIVEN, label: "No-show, place given away" },
];

export const GONE_STATES = [GIVEN_AWAY, NO_SHOW_GIVEN];

/** What happens to a class with too few people, in the words a sentence about it uses. */
export const SMALL_CLASS_OPTIONS = [
  { value: "ask", label: "ask staff" },
  { value: "cancel", label: "cancel it" },
];

/** The most minutes before a class any of these is asked: a week. */
const WEEK = 10_080;
/** A place is given away at most two hours before: further ahead nobody could have come yet. */
const GIVE_AWAY_MOST = 120;
/** How late the host may still do each: past it, what people were told would not be true. */
const LATE_BY = 15;

const number = { type: "number", min: 0, step: 1, personApproves: true, byLocation: true } as const;
const minutes = { ...number, max: WEEK } as const;

const words = {
  opens: "How long before the start people can check in, and a list can be ticked.",
  closes:
    "How long after the start people can still check themselves in. After it they are sent to the " +
    "desk. Staff can always tick somebody.",
  giveAway:
    "The place of somebody who has not checked in by this long before the start goes to the " +
    "waitlist by its own rule, and to anyone at the desk. The reminder says so. Never before " +
    "check-in has been open for 5 minutes.",
  fewer: "A class with fewer people booked than this is called off, or staff are asked.",
  fewerWhen: "How long before the start that is looked at. People are told then, never later.",
  fewerThen: "Whether the host cancels it by itself, or asks staff on Today.",
  coach:
    "The most people for each {term:staffmember} on a class. Another {term:staffmember} on it adds " +
    "as many. A class takes no more than its own places, and nobody books one that no " +
    "{term:staffmember} gives yet.",
  staff: "Places only staff can book, until they are let go.",
  staffWhen: "How long before the start places kept for staff are open to everyone.",
};
const OWN = " Empty: the organisation's setting.";

/** A class type's own values, each empty until it differs from the business's setting. */
export const classTypeDayFields = {
  checkInOpensMinutes: {
    ...minutes,
    max: 1_440,
    label: "Check-in opens (minutes before)",
    description: words.opens + OWN,
  },
  checkInClosesMinutes: {
    ...minutes,
    max: 1_440,
    label: "Check-in closes (minutes after the start)",
    description: words.closes + OWN,
  },
  giveAwayMinutes: {
    ...number,
    max: GIVE_AWAY_MOST,
    label: "Give the place away (minutes before)",
    description: `${words.giveAway}${OWN} 0: never.`,
  },
  smallClassFewer: {
    ...number,
    max: 100,
    label: "Too few people: fewer than",
    description: `${words.fewer}${OWN} 0: never.`,
  },
  smallClassMinutes: {
    ...minutes,
    label: "Too few people: looked at (minutes before)",
    description: words.fewerWhen + OWN,
  },
  smallClassThen: {
    type: "select",
    label: "Too few people: then",
    options: SMALL_CLASS_OPTIONS,
    description: words.fewerThen + OWN,
    personApproves: true,
  },
  coachPlaces: {
    ...number,
    max: 500,
    label: "Places for each {term:staffmember}",
    description: `${words.coach}${OWN} 0: only the class's own places count.`,
  },
  youngUnder: {
    ...number,
    max: 17,
    label: "Younger children: under (years)",
    description:
      "Children under this age have a number of their own for each {term:staffmember}. Empty: " +
      "everyone counts the same.",
  },
  youngCoachPlaces: {
    ...number,
    min: 1,
    max: 100,
    label: "Younger children for each {term:staffmember}",
    description:
      "How many children under that age one {term:staffmember} can look after. A child whose age " +
      "is not known counts as one of them.",
  },
  staffPlaces: {
    ...number,
    max: 500,
    label: "Places kept for staff",
    description: `${words.staff}${OWN} 0: none.`,
  },
  staffPlacesMinutes: {
    ...minutes,
    label: "Places kept for staff: let go (minutes before)",
    description: words.staffWhen + OWN,
  },
  turnUp: {
    type: "boolean",
    label: "Just turn up",
    description:
      "Nobody books its classes. They are on the timetable without a button, and staff tick in " +
      "whoever comes.",
    personApproves: true,
  },
} satisfies Record<string, FieldManifest>;

/** The business's settings: each starts as a business already running has it. */
export const daySettings = {
  checkInOpensMinutes: {
    ...minutes,
    max: 1_440,
    label: "Check-in opens (minutes before)",
    description: words.opens,
    default: 60,
  },
  checkInClosesMinutes: {
    ...minutes,
    max: 1_440,
    label: "Check-in closes (minutes after the start)",
    description: `${words.closes} Empty: it stays open until the class ends.`,
  },
  giveAwayMinutes: {
    ...number,
    max: GIVE_AWAY_MOST,
    label: "Give the place away (minutes before)",
    description: `${words.giveAway} Empty: never.`,
  },
  giveAwayCounts: {
    type: "boolean" as const,
    label: "Place given away: counts as a no-show",
    description:
      "Whether somebody whose place was given away has used the class and pays a no-show's fee. " +
      "Otherwise the class goes back on their plan.",
    default: false,
    personApproves: true,
  },
  smallClassFewer: {
    ...number,
    max: 100,
    label: "Too few people: fewer than",
    description: `${words.fewer} Empty: never.`,
  },
  smallClassMinutes: {
    ...minutes,
    label: "Too few people: looked at (minutes before)",
    description: words.fewerWhen,
    default: 120,
  },
  smallClassThen: {
    type: "select" as const,
    label: "Too few people: then",
    options: SMALL_CLASS_OPTIONS,
    description: words.fewerThen,
    default: "ask",
    personApproves: true,
  },
  coachPlaces: {
    ...number,
    max: 500,
    label: "Places for each {term:staffmember}",
    description: `${words.coach} Empty: only the class's own places count.`,
  },
  staffPlaces: {
    ...number,
    max: 500,
    label: "Places kept for staff",
    description: `${words.staff} Empty: none.`,
  },
  staffPlacesMinutes: {
    ...minutes,
    label: "Places kept for staff: let go (minutes before)",
    description: words.staffWhen,
    default: 120,
  },
  walkIns: {
    type: "boolean" as const,
    label: "Walk-ins",
    description: "Whether somebody not booked can be added to a class from its list.",
    default: true,
    personApproves: true,
  },
  stoppedDays: {
    type: "number" as const,
    label: "Tell staff when someone stops coming (days)",
    description:
      "Somebody with a plan who has not been in for this many days is on Today, once each time " +
      "they stop. Empty: nobody is told.",
    min: 1,
    max: 365,
    step: 1,
    personApproves: true,
  },
};

/** A number of a class type's, else the business's. */
const from = (name: keyof typeof classTypeDayFields & keyof typeof daySettings, via = "") => ({
  field: `${via}classType.${name}`,
  setting: name,
});

/** How long check-in is always open before a place is given away: nobody could have come sooner. */
const OPEN_FIRST = 5;
/** When a place is given away: the business's time, once people have been able to check in. */
const goesAt = {
  ...from("giveAwayMinutes", "class."),
  within: { ...from("checkInOpensMinutes", "class."), less: OPEN_FIRST },
};

/** When a class's list opens, for whoever checks themselves in and whoever ticks them. */
export const listOpens: WindowBound = {
  at: "class.startsAt",
  minutesBefore: from("checkInOpensMinutes", "class."),
};

/** When checking oneself in closes: so long after the start, or as the place is given away. */
export const checkInCloses: readonly CheckInCloses[] = [
  {
    until: { at: "class.startsAt", minutesAfter: from("checkInClosesMinutes", "class.") },
  },
  {
    until: { at: "class.startsAt", minutesBefore: goesAt },
    madeBefore: true,
  },
];

/** The place of whoever had one by then and has not come, once: used up only if it counts. */
const giveAway = (to: string, counts: boolean): TimedMove => ({
  from: "booked",
  to,
  at: "class.startsAt",
  minutesBefore: goesAt,
  lateBy: LATE_BY,
  sinceBefore: true,
  when: [{ setting: "giveAwayCounts", in: [counts] }],
  // An adult there with a child goes with the child's place, never before it (ADR 2331).
  unless: ["withChild"],
});
export const giveAwayMoves: readonly TimedMove[] = [
  giveAway(GIVEN_AWAY, false),
  giveAway(NO_SHOW_GIVEN, true),
];

/** A class with too few people, cancelled by the host where the business chose that. */
export const callOff: TimedMove = {
  from: "scheduled",
  to: "cancelled",
  at: "startsAt",
  minutesBefore: from("smallClassMinutes"),
  lateBy: LATE_BY,
  when: [{ ...from("smallClassThen"), in: ["cancel"] }],
  unless: ["keepOn", "classType.turnUp"],
  ifFewer: {
    object: "bookings.booking",
    on: "class",
    states: ["booked", "attended", "pending"],
    than: from("smallClassFewer"),
  },
  sets: {
    membersReason: "Too few people booked",
    cancelledReason: "Fewer people booked than the class needs",
  },
};

/** What a class keeps back: places past what its coaches can take, and those kept for staff. */
export const classKeeps: CapacityKeepsSpec = {
  each: {
    number: from("coachPlaces"),
    first: "staffMember",
    also: { object: "bookings.classcoach", on: "class", in: ["booked"] },
    young: {
      under: { field: "classType.youngUnder" },
      number: { field: "classType.youngCoachPlaces" },
    },
  },
  staff: {
    number: from("staffPlaces"),
    until: { at: "startsAt", minutesBefore: from("staffPlacesMinutes") },
    made: "bookedBy",
  },
};

const copied = { readOnly: true, description: "The class's, copied by the host." } as const;

/**
 * Another coach on a class beside the one who takes it: a shift at the class's time (ADR 0751),
 * cancelled with it. The class has more places while each is on it (ADR 2333).
 */
export const classCoach: ObjectSpec = {
  label: "Other {term:staffmember} on a class",
  plural: "Other {term:staffmembers} on classes",
  icon: "user-plus",
  navigation: "none",
  titleField: "title",
  titleDefault: { from: ["class"] },
  description:
    "A {term:staffmember} on a class beside the one who takes it. While each is on it the class may " +
    "have more places. Cancelled with the class, or when they are taken off it.",
  fields: {
    title: { type: "text", label: "Title" },
    class: { type: "relation", label: "Class", to: "bookings.class", required: true },
    staffMember: {
      type: "relation",
      label: "{Term:staffmember}",
      to: "bookings.staffmember",
      required: true,
      personApproves: true,
    },
    classType: { type: "relation", label: "Class type", to: "bookings.classtype", ...copied },
    startsAt: { type: "datetime", label: "Starts", ...copied },
    endsAt: { type: "datetime", label: "Ends", ...copied },
    timezone: { type: "timezone", label: "Time zone", ...copied },
    everyWeek: {
      type: "boolean",
      label: "Every week",
      description: "On the later classes of the same weekly class too, as each is made.",
      personApproves: true,
    },
    state: {
      type: "select",
      label: "State",
      options: [
        { value: "booked", label: "On it" },
        { value: "cancelled", label: "Taken off" },
      ],
    },
  },
  states: {
    field: "state",
    initial: "booked",
    moves: [{ from: "booked", to: "cancelled", by: ["host", "staff"], final: true }],
    follows: { relation: "class", when: { cancelled: "cancelled" }, from: ["booked"] },
  },
  staffed: {
    who: { field: "staffMember", account: "user" },
    starts: "startsAt",
    ends: "endsAt",
    zone: "timezone",
    kind: "classType",
    live: ["booked"],
    timesFrom: "class",
  },
  unique: [{ fields: ["class", "staffMember"], states: ["booked"] }],
  indexes: [["class"], ["staffMember", "startsAt"]],
};
