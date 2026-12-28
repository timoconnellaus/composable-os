// Memberships (stage 32b): what a gym sells its members. A membership plan is paid at one of its
// prices, each its own record (stage 151, ADR 2110): how much, how often (every 2 weeks, a month,
// once upfront) and for how long. It gives unlimited classes, or N a week or a month; a pass type is bought once (a class pack of N that
// expires, a drop-in as a pass of one, an intro offer once per person). What a member holds, a
// membership or a pass, is an allowance a booking spends (stage 31's Bookings pack).
//
// Everything that is a rule is the host's, declared here as behaviours (ADR 0404):
//   - a plan is `sellable` with `recurring` (ADR 0485): the provider charges the price chosen as
//     often as it says, on the payment day the business chose (ADR 2112), and the host's subscription to it grants a membership to its holder (`recurring.grants`, ADR 0510),
//     made and moved by the host in each verified event's batch, its state and its end following the
//     subscription (on trial, active, past due for at most 30 days, paused, ended). One free trial
//     per person per plan object is the host's (ADR 0489);
//   - a pass type is `sellable` (ADR 0435): a paid order line grants a pass with the type's uses and
//     an expiry the host writes (`grants.valid`, ADR 0511); a full refund voids it, uses already
//     spent stay spent; an intro offer is `onePerPerson` (ADR 0512): one per Person across every
//     intro type, held from the order's start, refused to a guest who only typed an address;
//   - a membership and a pass hold an `allowance` (ADRs 0493, 0494): uses per week, month or in
//     all, the class types, weekdays and times of day they pay for, spent by a booking of their own
//     Person, refused past the limit by the database for every actor;
//   - a member changes plan on the web (an upgrade now, prorated, applied once paid; a downgrade from
//     the next period) and pauses inside the plan's rules (`recurring.pausing`, stage 162, ADR 2220),
//     as staff do for them within the plan's bounds (`recurring.pause`): the host's `subscription.change` and `subscription.pause`, asked of the
//     provider, followed from its verified events (ADRs 0530, 0531). The membership's terms follow
//     the plan when the change takes effect; while paused it gives and spends nothing;
//   - a new member may end their membership in the business's cooling-off period
//     (`recurring.coolingOff`, the `coolingOffDays` setting, ADR 0647): the host's
//     `subscription.coolOff`, every paid period owed back, each refund approved by a person;
//   - a plan may ask for notice, and its contract for a fee when somebody leaves early
//     (`recurring.leaving`, stage 161, ADR 2210): off until a person turns it on, kept as agreed on
//     each subscription, and worked out by the host (`subscription.leaving`);
//   - every term of a membership or a pass is read-only: only the host (and this pack's own staff
//     tools, which a person calls) writes it, never a caller of the generic record operations.
// The tools in tools.ts and plan-tools.ts compose the host's operations and hold no rule of their own.
import {
  AGES,
  type AgreementsSpec,
  ageFields,
  anywayFields,
  defineExtension,
  LEAVING_EARLY,
  LEAVING_NOTICE_UNITS,
  NEEDS,
  needsField,
  type PAUSE_FEES,
  type PAUSE_FIRST,
  type PAUSE_MOST_IN,
  type PAUSE_PRICE,
  type PAUSE_STARTS,
  type PAUSE_UNITS,
  type PAUSE_WHO,
  WHO_CAN_FIELDS,
  WORKS_AT_FIELDS,
  whoFields,
  whoPlansField,
  worksAtFields,
} from "@composable-os/sdk";
import { membershipsAutomations } from "./automations.ts";
import { membershipsDashboards } from "./dashboards.ts";
import { movePass, savePassType } from "./pass-tools.ts";
import { buyPlan, plans, savePlan, staffPlans } from "./plan-tools.ts";
import { membershipsRoutineMail } from "./routine-mail.ts";
import {
  buy,
  givePass,
  holdings,
  mine,
  passTypes,
  roomPlans,
  roomPlansSave,
  takePass,
  voidPass,
} from "./tools.ts";

/** Who a plan or a pass type is for, which anyone deciding on one reads: its ages (ADR 2041), and what somebody has first (ADR 2170). */
const WHO_READS = [AGES.from, AGES.to, AGES.in, NEEDS.field];

/** Who can have a plan, one of its prices or a pass (stage 170, ADR 2300). */
const whoCanFields = () => ({ ...whoFields(), ...whoPlansField("memberships.plan") });

/** Where a plan or a pass works, which anyone deciding on one reads (ADR 2281). */
const WORKS_READS = [WORKS_AT_FIELDS.field, WORKS_AT_FIELDS.locations];

/** Weekdays as the host's local time numbers them (ISO: 1 is Monday), for an off-peak limit. */
const WEEKDAYS = [
  { value: "1", label: "Monday" },
  { value: "2", label: "Tuesday" },
  { value: "3", label: "Wednesday" },
  { value: "4", label: "Thursday" },
  { value: "5", label: "Friday" },
  { value: "6", label: "Saturday" },
  { value: "7", label: "Sunday" },
];

const PER = [
  { value: "week", label: "A week" },
  { value: "month", label: "A month" },
];

/**
 * The day everybody pays (stage 151, ADR 2112): the business's settings, and the same on a plan
 * that has its own. The host reads both; the plan editor writes the plan's.
 */
const PAY_DAY_OPTIONS = [
  { value: "joined", label: "The day they joined" },
  { value: "shared", label: "The same day for everybody" },
];
const PAY_FIRST_OPTIONS = [
  { value: "days", label: "Only the days until then" },
  { value: "full", label: "A whole payment" },
];
const PAY_NAMES = {
  day: "payDay",
  weekday: "payWeekday",
  date: "payDate",
  first: "payFirst",
};

/** What notice is counted in, and what leaving inside a contract takes (stage 161, ADR 2210). */
const NOTICE_UNIT_LABELS = {
  days: "Days",
  weeks: "Weeks",
  months: "Months",
  payments: "More payments",
} satisfies Record<(typeof LEAVING_NOTICE_UNITS)[number], string>;
const LEAVE_EARLY_LABELS = {
  staff: "Only staff can end it",
  amount: "A set amount",
  share: "A share of what is left to pay",
  free: "Nothing",
} satisfies Record<(typeof LEAVING_EARLY)[number], string>;

/** Who pauses, and what it takes (stage 162, ADR 2220). */
const PAUSE_WHO_LABELS = {
  members: "The {term:customers} themselves",
  ask: "Staff, when asked",
  special: "Only for a special reason",
} satisfies Record<(typeof PAUSE_WHO)[number], string>;
const PAUSE_UNIT_LABELS = {
  weeks: "Weeks",
  months: "Months",
} satisfies Record<(typeof PAUSE_UNITS)[number], string>;
const PAUSE_MOST_IN_LABELS = {
  year: "A calendar year",
  rolling: "Any 12 months",
} satisfies Record<(typeof PAUSE_MOST_IN)[number], string>;
const PAUSE_FEE_LABELS = {
  free: "Nothing",
  once: "One fee",
  week: "A fee for each week",
  month: "A fee for each month",
  share: "A share of the price",
} satisfies Record<(typeof PAUSE_FEES)[number], string>;
const PAUSE_STARTS_LABELS = {
  any: "Any day",
  payment: "Payment days only",
} satisfies Record<(typeof PAUSE_STARTS)[number], string>;
const PAUSE_FIRST_LABELS = {
  weeks: "The first weeks",
  months: "The first months",
  contract: "The contract",
} satisfies Record<(typeof PAUSE_FIRST)[number], string>;
const PAUSE_PRICE_LABELS = {
  same: "As the plan says",
  own: "Its own",
  none: "No pausing",
} satisfies Record<(typeof PAUSE_PRICE)[number], string>;
const optionsOf = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));
/** Read together by the host, and set together in the plan editor. */
const pauseNumber = (label: string, max: number, description?: string) =>
  ({
    type: "number",
    label,
    min: 1,
    max,
    step: 1,
    ...(description ? { description } : {}),
    personApproves: true,
  }) as const;

/** What happens to a plan someone is getting too old for (stage 163, ADR 2233). */
const TOO_OLD = [
  { value: "move", label: "Move them to another plan" },
  { value: "end", label: "End it" },
  { value: "ask", label: "Ask the family" },
];

/** How a price is shown to members: by the week, or as it is paid. */
const SHOW_AS = [
  { value: "weeks", label: "A week's worth, when paid every 2 to 4 weeks" },
  { value: "always", label: "Always a week's worth" },
  { value: "never", label: "As it is paid" },
];

/**
 * Gym dues (the provider's "Fitness Centers - Dues and Membership Fees"): taxed only once a human
 * admin turns tax on (ADR 0479). Whether the provider needs the gym's address as the place is an
 * open check of the test-mode runbook.
 */
const GYM_DUES = { code: "txcd_50021001" };

/**
 * Where agreement may be needed (stage 44, ADR 0641): the business attaches its documents (its
 * terms, a waiver) to "membership"; nothing is needed until it does. The plans and passes blocks
 * show what is due and let a person agree (stage 44 step 5).
 */
const BUYING = {
  point: "membership",
  label: "Buying a membership or a pass",
  suggests: ["terms", "waiver", "health", "guardian"],
} satisfies AgreementsSpec;

const ON_SALE = [
  { value: "draft", label: "Draft" },
  { value: "on_sale", label: "On sale" },
  { value: "retired", label: "No longer sold" },
];

/** What a plan or a pass type pays for: classes, one-to-one sessions (stage 49), or both. */
const COVERS = [
  { value: "classes", label: "Classes" },
  { value: "sessions", label: "One-to-one sessions" },
];
/** A pass may pay for rooms too, or for rooms alone (stage 182): a plan says its rooms by themselves. */
const PASS_COVERS = [...COVERS, { value: "rooms", label: "Rooms" }];

/** When a pass's days start (stage 182, ADR 2420). Empty: from the minute it is bought, as before. */
const STARTS = [
  { value: "bought", label: "The day it's bought" },
  { value: "booking", label: "The first booking" },
  { value: "visit", label: "The first visit" },
  { value: "staff", label: "The day we start it" },
];

/**
 * What a plan or a pass type allows, copied onto the membership or the pass it grants: what it
 * pays for (empty: classes only, as before sessions existed), the class types (empty: every one)
 * and the services (empty: every one) it pays for, weekdays (empty: every day) and a time of day,
 * in minutes after local midnight (empty: no bound).
 */
const limits = (readOnly: boolean, covers: typeof COVERS = COVERS) =>
  ({
    covers: {
      type: "multiSelect",
      label: "Pays for",
      options: covers,
      description:
        "Classes, one-to-one sessions (Bookings' appointments), or both. Empty: classes only.",
      ...(readOnly ? { readOnly: true } : {}),
    },
    services: {
      type: "relation",
      label: "Services",
      to: "bookings.service",
      many: true,
      description:
        "The one-to-one sessions it pays for, when it pays for sessions. Empty: every one.",
      ...(readOnly ? { readOnly: true } : {}),
    },
    classTypes: {
      type: "relation",
      label: "Class types",
      to: "bookings.classtype",
      many: true,
      description: "Empty: every class type.",
      ...(readOnly ? { readOnly: true } : {}),
    },
    weekdays: {
      type: "multiSelect",
      label: "Days",
      options: WEEKDAYS,
      description: "Empty: every day.",
      ...(readOnly ? { readOnly: true } : {}),
    },
    fromMinute: {
      type: "number",
      label: "Classes from",
      format: "timeOfDay",
      min: 0,
      max: 1440,
      step: 1,
      description:
        "A class must start at or after this time of day (minutes after local midnight: 540 is " +
        "09:00). Empty: any.",
      ...(readOnly ? { readOnly: true } : {}),
    },
    // An upper bound (U14, review of #569): 1440 is the end of the day, and the plan's own
    // field refuses 0, which no class starts before. The copies keep what the plan had.
    untilMinute: {
      type: "number",
      label: "Classes before",
      format: "timeOfDayEnd",
      min: readOnly ? 0 : 1,
      max: 1440,
      step: 1,
      description:
        "A class must start before this time of day (minutes after local midnight: 960 is " +
        "16:00, 1440 the end of the day). Empty: any.",
      ...(readOnly ? { readOnly: true } : {}),
    },
  }) as const;

/**
 * A plan's or a pass type's own booking rules (stage 153, ADR 2130), read from the plan itself, not
 * copied onto what it grants: a gym that opens booking further ahead does so for everyone on it.
 */
const WINDOW = {
  opensDays: {
    type: "number",
    label: "Booking opens (days before)",
    description:
      "People on it may book this many days before a class. Empty: the usual number. Someone " +
      "holding more than one gets the longest.",
    min: 0,
    max: 56,
    step: 0.5,
    personApproves: true,
  },
  closesMinutes: {
    type: "number",
    label: "Booking closes (minutes before)",
    description:
      "People on it may book until this many minutes before a class (0: until it starts). Empty: " +
      "the usual time.",
    min: 0,
    max: 10_080,
    step: 1,
    personApproves: true,
  },
  // The same class every week (stage 166, ADR 2260), where Bookings leaves it to chosen plans.
  repeatsClasses: {
    type: "boolean",
    label: "Can repeat a class every week",
    description:
      "Asked only when the Class settings let chosen plans repeat a class. Then people on it can " +
      "have the same class booked for them every week.",
    personApproves: true,
  },
} as const;

/** What of its classes someone may use on a one to one, and whether a missed one can be made up. */
const TAKES = {
  sessionUses: {
    type: "number",
    label: "A one to one takes",
    description:
      "How many of its classes one one-to-one session takes: 2, and two classes a week is two " +
      "classes or one session. Empty: as many as the service says.",
    min: 1,
    max: 100,
    step: 1,
  },
} as const;
const MAKE_UPS = {
  makeUps: {
    type: "boolean",
    label: "Missed classes can be made up",
    description:
      "Where the Class settings give make-ups. Off: {term:customers} on it never get one. Empty: they do.",
    personApproves: true,
  },
} as const;

/**
 * What a holder pays for: stage 31's bookings (`bookings.booking`, whose `paidBy` lists this pack),
 * by the class type, the local weekday and the local minute the host copies onto the booking.
 */
const SPENDS_ON_CLASSES = {
  object: "bookings.booking",
  when: [
    // A booking is a class: paid for unless the holder pays for sessions only (empty: classes).
    { value: "classes", in: "covers" },
    // Where the class is: the plan's locations (stage 168, ADR 2281).
    { field: "location", worksAt: true as const },
    { field: "classType", in: "classTypes" },
    { field: "weekday", in: "weekdays" },
    { field: "minute", atLeast: "fromMinute" },
    { field: "minute", below: "untilMinute" },
  ],
};

/**
 * Stage 49's appointments (`bookings.appointment`, whose `paidBy` lists this pack), by the service
 * the host copies onto the appointment and its local weekday and minute. Only a holder that says
 * it pays for sessions does (`empty: "none"`): a class pass never pays for a session (ADR 0764).
 */
const SPENDS_ON_SESSIONS = {
  object: "bookings.appointment",
  takes: "sessionUses",
  when: [
    { value: "sessions", in: "covers", empty: "none" as const },
    { field: "placeId", worksAt: true as const },
    { field: "serviceId", in: "services" },
    { field: "weekday", in: "weekdays" },
    { field: "minute", atLeast: "fromMinute" },
    { field: "minute", below: "untilMinute" },
  ],
};

const SPENDS_ON = [SPENDS_ON_CLASSES, SPENDS_ON_SESSIONS];

/**
 * A room its member books for themselves (`bookings.roombooking`, stage 158), when their plan
 * includes the room and works where it is. Counted on its own, so a sauna never uses up a class, and against the plan as it
 * is now: a room added to a plan is every member's on it, new and old (ADR 2182).
 */
const SPENDS_ON_ROOMS = {
  object: "bookings.roombooking",
  when: [
    { field: "roomId", in: "plan.rooms", empty: "none" as const },
    { field: "placeId", worksAt: true as const },
  ],
  apart: { uses: "plan.roomUses", per: "week" as const },
};

/** A room on a pass that pays for rooms (stage 182): one of its uses, as a class is. */
const SPENDS_PASS_ON_ROOMS = {
  object: "bookings.roombooking",
  when: [
    { value: "rooms", in: "covers", empty: "none" as const },
    { field: "roomId", in: "passtype.rooms" },
  ],
};

const RUNNING = ["trialing", "active", "past_due", "unpaid", "paused"] as const;

/** A membership follows its subscription: the host moves it from any running state to another. */
const followMoves = [
  ...RUNNING.map((to) => ({
    from: RUNNING.filter((s) => s !== to),
    to,
    by: ["host" as const],
  })),
  { from: [...RUNNING], to: "ended", by: ["host" as const], final: true },
];

export default defineExtension({
  id: "memberships",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Memberships",
  description:
    "Membership plans, each with its own prices, and class passes bought once, with what each allows " +
    "and what a member has left.",
  // A plan and a pass name the class types and the services (one-to-one sessions, stage 49) they
  // pay for, both Bookings' (the class type since stage 78, ADR 0980), so Bookings is installed
  // first. What they pay for, classes and sessions, is Bookings' anyway.
  requires: ["bookings"],
  permissions: {
    read: ["person", "bookings.classtype"],
    // The task to hand a new member what comes with their plan (stage 187).
    write: ["task"],
    // record.* and my.* are not listed: they are granted by object (Memberships' own, and the
    // read list above), and a listed one would reach every object.
    operations: [
      "public.list",
      // The currency a plan's prices are in, for the plan editor (staff).
      "order.settings.get",
      // Whose days a pass's are (staff moving them).
      "settings.timezone",
      // Whether notice and leaving fees are switched on (staff).
      "extensionSettings.list",
      "allowance.list",
      // Which plans and passes are for someone's age: the member's, or their child's (ADR 2041).
      "person.agesFit",
      // What a price or an age is at a location (stage 168).
      "location.values.at",
      // Where a plan works and what it costs there, for the plan editor (staff).
      "location.shown",
      "location.values.list",
      "location.values.set",
      // Who else each is for, and the offers on it (stage 170, ADRs 2300 and 2302).
      "person.whoFits",
      "discount.onSale",
      // What a plan or a pass needs first, and what staff may ask for (stage 157).
      "needs.check",
      "needs.choices",
      "order.start",
      "order.takeFree",
      // The member's own id and the children staff linked to them (ADR 0540).
      "me.family",
    ],
    // routine-mail and email-send: the one email before an intro ends (routine-mail.ts).
    modules: ["ops", "routine-mail", "email-send"],
  },
  objects: {
    plan: {
      label: "Membership plan",
      plural: "Membership plans",
      icon: "repeat",
      titleField: "title",
      // Made in the plan editor (the `plans` screen, stage 151), never in the host's dialog, which
      // would leave it with no price.
      description:
        "A membership: unlimited classes, or a number a week or a month, of the class types and " +
        "times it allows. What it costs is its prices. One free trial per person per plan.",
      place: { key: "people", order: 30 },
      // Who may hold it, by age (stage 144, ADR 2041): the member's, never the payer's.
      ages: AGES,
      // And by who they are: new here, with proof, a local, a family (stage 170, ADR 2300).
      whoCan: WHO_CAN_FIELDS,
      // A level or a skill they have first (stage 157, ADR 2170): the member, never the payer.
      needs: NEEDS,
      fields: {
        title: { type: "text", label: "Title", required: true },
        summary: {
          type: "text",
          label: "What it gives, in a line",
          description: 'Shown with the plan: "3 classes a week, off-peak".',
        },
        description: { type: "text", label: "Description" },
        // What a plan cost before prices were records of their own (stage 151): the upgrade gave
        // each plan one price of this amount a month, and nothing reads it since.
        price: { type: "currency", label: "Price per month, before prices", readOnly: true },
        group: {
          type: "text",
          label: "Group",
          maxLength: 60,
          description: 'The heading it stands under in the list of plans: "Adults", "Juniors".',
        },
        position: {
          type: "number",
          label: "Order",
          min: 0,
          max: 1000,
          step: 1,
          description: "Plans are listed in this order. Empty: after the others, by name.",
        },
        uses: {
          type: "number",
          label: "Classes per period",
          min: 1,
          max: 1000,
          step: 1,
          description: "Empty: unlimited.",
        },
        per: {
          type: "select",
          label: "Per",
          required: true,
          default: "week",
          options: PER,
        },
        ...limits(false),
        ...TAKES,
        ...MAKE_UPS,
        ...worksAtFields(),
        ...WINDOW,
        // Set beside the room, on Bookings' Rooms screen (roomPlansSave).
        rooms: {
          type: "relation",
          label: "Rooms it includes",
          to: "bookings.room",
          many: true,
          description:
            "Rooms {term:customers} on this plan book at no extra cost. Empty: none. A change " +
            "reaches everyone on the plan at once.",
          personApproves: true,
        },
        roomUses: {
          type: "number",
          label: "Room bookings a week",
          min: 1,
          max: 100,
          step: 1,
          description: "All its rooms together. Empty: as often as each room allows.",
          personApproves: true,
        },
        ...ageFields(),
        ...whoCanFields(),
        ...needsField(),
        trialDays: {
          type: "number",
          label: "Free trial (days)",
          min: 0,
          max: 90,
          step: 1,
          description: "Empty or 0: charged from the start. A person gets one trial on any plan.",
        },
        // Holding this plan gives the online programs a business sells as courses (stage 93
        // step 19, ADR 1280): Courses' access reads it, and nothing does without Courses.
        includesOnline: {
          type: "boolean",
          label: "Includes online courses",
          description:
            "Members on this plan get every online course, online programs included, at no extra cost.",
        },
        // What a new member is given with it (stage 187, ADR 2474): passes, by the host as they
        // join, and something staff hand over.
        comesWith: {
          type: "relation",
          label: "Comes with",
          to: "memberships.passtype",
          many: true,
          description:
            "Passes given free as they join, each once for a person: a first one to one, a guest pass.",
        },
        comesWithThing: {
          type: "text",
          label: "And something handed over",
          maxLength: 80,
          description: "A T-shirt, a pair of gloves: staff get a task to hand it over.",
        },
        comesWithWords: {
          type: "text",
          label: "What comes with it, as {term:customers} read it",
          readOnly: true,
          description: "Written when the plan is saved, from the two above.",
        },
        pauseMinDays: {
          type: "number",
          label: "Shortest pause (days)",
          min: 1,
          max: 366,
          step: 1,
          description:
            "Where the plan says nothing of who pauses, staff do, for at least this long. Empty: 1 day.",
        },
        pauseMaxDays: {
          type: "number",
          label: "Longest pause (days)",
          min: 1,
          max: 366,
          step: 1,
          description: "And at most this long. Empty: a year.",
        },
        // What pausing takes (stage 162, ADR 2220), kept as agreed on each subscription. Empty: staff
        // only, by the days above.
        pauseWho: {
          type: "select",
          label: "Who starts a pause",
          options: optionsOf(PAUSE_WHO_LABELS),
          description: "Empty: only staff.",
          personApproves: true,
        },
        pauseUnit: {
          type: "select",
          label: "Pauses are counted in",
          options: optionsOf(PAUSE_UNIT_LABELS),
          personApproves: true,
        },
        pauseMin: pauseNumber("Shortest pause", 52, "In weeks or months, as counted."),
        pauseMax: pauseNumber("Longest pause", 52),
        pauseStep: pauseNumber("In steps of", 52, "Empty: any length between the two."),
        pauseMostIn: {
          type: "select",
          label: "The most in",
          options: optionsOf(PAUSE_MOST_IN_LABELS),
          personApproves: true,
        },
        pauseMost: pauseNumber("The most in all", 52, "Empty: no limit."),
        pauseTimes: pauseNumber("How many pauses", 52, "Empty: any number."),
        pauseNotice: { ...pauseNumber("Notice for a pause (days)", 90), min: 0 },
        pauseFee: {
          type: "select",
          label: "A pause costs",
          options: optionsOf(PAUSE_FEE_LABELS),
          personApproves: true,
        },
        pauseFeeAmount: {
          type: "currency",
          label: "Pause fee",
          min: 0,
          description: "A price can have its own.",
          personApproves: true,
        },
        pauseFeeShare: pauseNumber("Share of the price (%)", 100),
        pauseStarts: {
          type: "select",
          label: "Pauses start and end on",
          options: optionsOf(PAUSE_STARTS_LABELS),
          personApproves: true,
        },
        pauseFirstUnit: {
          type: "select",
          label: "No pause during",
          options: optionsOf(PAUSE_FIRST_LABELS),
          personApproves: true,
        },
        pauseFirst: pauseNumber("For how many", 104),
        pauseAdds: {
          type: "boolean",
          label: "Added to the end of the contract",
          personApproves: true,
        },
        // One payment day for this plan's members (ADR 2112): empty, the business's own setting.
        payDay: {
          type: "select",
          label: "Payment day",
          options: PAY_DAY_OPTIONS,
          description: "Empty: as the Memberships settings say.",
        },
        payWeekday: {
          type: "select",
          label: "Weekday, for prices paid by the week",
          options: WEEKDAYS,
        },
        payDate: {
          type: "number",
          label: "Date, for prices paid by the month or year",
          min: 1,
          max: 28,
          step: 1,
        },
        payFirst: { type: "select", label: "The first payment is", options: PAY_FIRST_OPTIONS },
        // When someone on it gets too old for it (ADR 2233): empty, as Ages and families says.
        tooOld: {
          type: "select",
          label: "When someone is too old for it",
          options: TOO_OLD,
          description: "Empty: as Settings, Ages and families, says.",
        },
        tooOldPlan: { type: "relation", label: "The plan they move to", to: "memberships.plan" },
        tooOldPrice: { type: "relation", label: "At this price", to: "memberships.price" },
        showAs: {
          type: "select",
          label: "Show its prices as",
          options: SHOW_AS,
          defaultSetting: "showAs",
        },
        // What leaving takes (stage 161, ADR 2210), asked only of people who join while the business
        // has it switched on (the `leavingOn` setting). Empty: nothing, as before it could be set.
        noticeCount: {
          type: "number",
          label: "Notice",
          min: 0,
          max: 366,
          step: 1,
          description: "How much notice {term:customers} give before they leave. Empty or 0: none.",
          personApproves: true,
        },
        noticeUnit: {
          type: "select",
          label: "Notice is counted in",
          options: LEAVING_NOTICE_UNITS.map((value) => ({
            value,
            label: NOTICE_UNIT_LABELS[value],
          })),
          personApproves: true,
        },
        leaveEarly: {
          type: "select",
          label: "Leaving during a contract",
          options: LEAVING_EARLY.map((value) => ({ value, label: LEAVE_EARLY_LABELS[value] })),
          description: "Never more than what is left to pay. Empty: nothing is asked.",
          personApproves: true,
        },
        leaveAmount: {
          type: "currency",
          label: "Leaving fee",
          min: 0,
          description: "With a set amount. A price can have its own.",
          personApproves: true,
        },
        leaveShare: {
          type: "number",
          label: "Share of what is left (%)",
          min: 1,
          max: 100,
          step: 1,
          personApproves: true,
        },
        leaveReasons: {
          type: "text",
          label: "Free with proof for",
          maxLength: 600,
          description: "Reasons that make leaving free, with commas between. Staff say yes or no.",
          personApproves: true,
        },
        status: { type: "select", label: "Status", default: "draft", options: ON_SALE },
      },
      worksAt: WORKS_AT_FIELDS,
      public: {
        read: [
          "title",
          "summary",
          "description",
          "group",
          "position",
          "showAs",
          "covers",
          "uses",
          "per",
          "classTypes",
          "weekdays",
          "fromMinute",
          "untilMinute",
          ...WORKS_READS,
          ...WHO_READS,
          "rooms",
          "roomUses",
          "trialDays",
          "includesOnline",
          "comesWithWords",
          "opensDays",
          "closesMinutes",
        ],
        when: { field: "status", in: ["on_sale"] },
      },
      sellable: {
        price: "price",
        // Used in person, so it may be started in the app; one with the online courses in it is
        // started on the website (stage 171, ADR 2310).
        usedIn: { online: [{ first: ["includesOnline"], in: [true] }] },
        tax: GYM_DUES,
        // In the finance reports (ADR 0792): a paid period is earned day by day over it.
        finance: { category: { key: "memberships", label: "Memberships" }, earned: "over_period" },
        recurring: {
          // What a plan from before its prices were records is paid by: each became one price a
          // month (ADR 2110).
          interval: "month",
          prices: {
            object: "price",
            plan: "plan",
            amount: "amount",
            unit: "unit",
            count: "count",
            lengthUnit: "lengthUnit",
            length: "length",
            next: "next",
            shown: "shown",
            // Where a price for some people goes once someone stops being one of them (ADR 2302).
            after: "whoAfter",
            order: "position",
            saleWindow: { from: "saleFrom", until: "saleTo" },
            contract: "contract",
            stops: "stops",
            leaveAmount: "leaveAmount",
            pause: {
              rule: "pauseRule",
              max: "pauseMax",
              most: "pauseMost",
              amount: "pauseFeeAmount",
            },
          },
          // What leaving takes, kept on the subscription as it was when they joined (ADR 2210).
          leaving: {
            settings: { on: "leavingOn", tellDays: "contractTellDays", startWithin: "startWithin" },
            plan: {
              noticeCount: "noticeCount",
              noticeUnit: "noticeUnit",
              early: "leaveEarly",
              amount: "leaveAmount",
              share: "leaveShare",
              reasons: "leaveReasons",
            },
          },
          payDay: { settings: PAY_NAMES, plan: PAY_NAMES },
          tooOld: { what: "tooOld", plan: "tooOldPlan", price: "tooOldPrice" },
          // Taken once with the first payment, each as its own line (stage 160, ADR 2200).
          joiningFees: {
            object: "fee",
            plan: "plan",
            price: "price",
            name: "name",
            amount: "amount",
            order: "position",
            kept: "kept",
          },
          trialDays: "trialDays",
          // Staff pause a membership for a set time (decision 10, ADR 0531): nothing charged, no
          // classes, until the provider resumes it on its date.
          pause: { minDays: "pauseMinDays", maxDays: "pauseMaxDays" },
          // And members by themselves, where the plan says so (stage 162, ADR 2221).
          pausing: {
            plan: {
              who: "pauseWho",
              unit: "pauseUnit",
              min: "pauseMin",
              max: "pauseMax",
              step: "pauseStep",
              mostIn: "pauseMostIn",
              most: "pauseMost",
              times: "pauseTimes",
              notice: "pauseNotice",
              fee: "pauseFee",
              amount: "pauseFeeAmount",
              share: "pauseFeeShare",
              starts: "pauseStarts",
              firstUnit: "pauseFirstUnit",
              first: "pauseFirst",
              adds: "pauseAdds",
            },
            reasons: {
              object: "pausereason",
              name: "name",
              longest: "longest",
              unit: "unit",
              free: "free",
              proof: "proof",
              order: "position",
            },
          },
          // A new member may end it within the business's cooling-off days for a full refund,
          // each refund approved by a person (stage 44 step 7, decision 11, ADR 0647).
          coolingOff: { setting: "coolingOffDays" },
          // What a subscription to it gives its holder, kept in step by the host (ADR 0510).
          grants: {
            object: "membership",
            set: {
              person: "subscription.holder",
              payer: "subscription.payer",
              plan: "item",
              subscription: "subscription",
              title: "item.title",
              uses: "item.uses",
              sessionUses: "item.sessionUses",
              per: "item.per",
              covers: "item.covers",
              services: "item.services",
              classTypes: "item.classTypes",
              weekdays: "item.weekdays",
              fromMinute: "item.fromMinute",
              untilMinute: "item.untilMinute",
              worksAt: "item.worksAt",
              locations: "item.locations",
            },
            from: "from",
            until: "until",
            // The passes that come with it, each once a person (stage 187, ADR 2474).
            also: "comesWith",
            states: {
              trialing: "trialing",
              active: "active",
              past_due: "past_due",
              unpaid: "unpaid",
              paused: "paused",
              ended: "ended",
            },
          },
        },
      },
      // The host asks when a subscription to a plan or an order for a pass type starts (ADR 0644).
      agreements: { ...BUYING, inlineStep: true },
    },
    // One price of one plan (stage 151, ADR 2110). What a member agreed to is frozen on their
    // subscription, so changing or removing one touches nobody who joined at it.
    price: {
      label: "Plan price",
      plural: "Plan prices",
      icon: "tag",
      titleField: "title",
      navigation: "none",
      description:
        "One price of a membership plan: how much, how often it is paid, how long it lasts and " +
        "the price it moves to after. A plan can have several, for the {term:customer} to choose from.",
      // A price of its own for some people: $98, $88 with proof.
      whoCan: WHO_CAN_FIELDS,
      fields: {
        title: {
          type: "text",
          label: "Price",
          readOnly: true,
          description: "Written when the plan is saved: $64 every 2 weeks, 12 months.",
        },
        plan: { type: "relation", label: "Plan", to: "memberships.plan", required: true },
        // A location may have its own (stage 168, ADR 2283): people pay their home location's.
        amount: { type: "currency", label: "Amount", required: true, min: 0, byLocation: true },
        unit: {
          type: "select",
          label: "Paid by the",
          required: true,
          default: "week",
          options: [
            { value: "week", label: "Week" },
            { value: "month", label: "Month" },
            { value: "year", label: "Year" },
            { value: "once", label: "Once, upfront" },
          ],
        },
        count: {
          type: "number",
          label: "Every how many",
          min: 1,
          max: 52,
          step: 1,
          description: "2 with Week: every 2 weeks. Empty: 1.",
        },
        lengthUnit: {
          type: "select",
          label: "Lasts for a number of",
          default: "none",
          options: [
            { value: "none", label: "No contract" },
            { value: "weeks", label: "Weeks" },
            { value: "months", label: "Months" },
            { value: "payments", label: "Payments" },
          ],
        },
        length: { type: "number", label: "How many", min: 1, max: 520, step: 1 },
        next: {
          type: "relation",
          label: "Then moves to",
          to: "memberships.price",
          description:
            "The price it moves to by itself when its length is over. Empty: it keeps going at " +
            "the same price.",
        },
        contract: {
          type: "boolean",
          label: "They agree to stay that long",
          description:
            "For a price that moves to another: on, its length is a contract; off, a short price " +
            "to begin with.",
          personApproves: true,
        },
        stops: {
          type: "boolean",
          label: "Stops when its length is over",
          description: "Off: it keeps going at the same price, or moves to another.",
          personApproves: true,
        },
        leaveAmount: {
          type: "currency",
          label: "Its own leaving fee",
          min: 0,
          description: "Empty: the plan's.",
          personApproves: true,
        },
        // Its own pausing (stage 162): $64 with 8 weeks a year, $88 with none.
        pauseRule: {
          type: "select",
          label: "Pausing",
          options: optionsOf(PAUSE_PRICE_LABELS),
          personApproves: true,
        },
        pauseMax: pauseNumber("Its own longest pause", 52, "Empty: the plan's."),
        pauseMost: pauseNumber("Its own most in all", 52, "Empty: the plan's."),
        pauseFeeAmount: {
          type: "currency",
          label: "Its own pause fee",
          min: 0,
          description: "Empty: the plan's. 0: free.",
          personApproves: true,
        },
        position: { type: "number", label: "Order", min: 0, max: 1000, step: 1 },
        shown: {
          type: "select",
          label: "Shown on the list of plans",
          default: "shown",
          options: [
            { value: "shown", label: "Yes" },
            { value: "hidden", label: "No, staff only" },
          ],
        },
        ...whoCanFields(),
        whoAfter: {
          type: "relation",
          label: "If it stops being theirs",
          to: "memberships.price",
          description:
            "The price they move to when their proof ends, or they stop being who it is for; they " +
            "are told first. Empty: the plan's usual one.",
        },
        saleFrom: { type: "datetime", label: "On sale from" },
        saleTo: { type: "datetime", label: "On sale until" },
      },
      public: {
        read: [
          "title",
          "plan",
          "amount",
          "unit",
          "count",
          "lengthUnit",
          "length",
          "next",
          "contract",
          "stops",
          "position",
          "saleFrom",
          "saleTo",
        ],
        when: [{ field: "shown", in: ["shown"] }, { via: "plan" }],
      },
      indexes: [["plan"]],
    },
    // One joining fee of one plan, or of one of its prices (stage 160, ADR 2200). Not public: what
    // someone is charged on joining is the host's answer for them (`subscription.quote`).
    fee: {
      label: "Joining fee",
      plural: "Joining fees",
      icon: "tag",
      titleField: "name",
      navigation: "none",
      description:
        "A fee taken once, with the first payment on a membership plan. A {term:customer} who " +
        "moves between plans without a break is not charged it again.",
      fields: {
        name: { type: "text", label: "Name", required: true, maxLength: 60 },
        plan: { type: "relation", label: "Plan", to: "memberships.plan", required: true },
        price: {
          type: "relation",
          label: "Only with this price",
          to: "memberships.price",
          description: "Empty: with every price of the plan.",
        },
        amount: { type: "currency", label: "Amount", required: true, min: 0, byLocation: true },
        kept: {
          type: "boolean",
          label: "Kept when they leave in the cooling-off days",
          personApproves: true,
        },
        position: { type: "number", label: "Order", min: 0, max: 1000, step: 1 },
      },
      indexes: [["plan"]],
    },
    // Why staff pause somebody outside the plan's limits (stage 162, ADR 2224): members ask for one.
    pausereason: {
      label: "Special reason to pause",
      plural: "Special reasons to pause",
      icon: "circle-pause",
      titleField: "name",
      byHand: { label: "New reason", fields: ["name", "longest", "unit", "free", "proof"] },
      navigation: "settings",
      place: { key: "people" },
      description:
        "Reasons {term:customers} can ask to pause for that are outside the yearly limit: an " +
        "illness, a pregnancy. Staff say yes or no.",
      fields: {
        name: {
          type: "text",
          label: "Reason",
          required: true,
          maxLength: 60,
          description: "The name {term:customers} choose it by: Illness or injury.",
          personApproves: true,
        },
        longest: {
          type: "number",
          label: "Longest",
          min: 1,
          max: 52,
          step: 1,
          description: "Empty: until staff or the {term:customer} end it.",
          personApproves: true,
        },
        unit: {
          type: "select",
          label: "Counted in",
          default: "months",
          options: optionsOf(PAUSE_UNIT_LABELS),
          personApproves: true,
        },
        free: {
          type: "boolean",
          label: "No fee",
          default: true,
          personApproves: true,
        },
        proof: {
          type: "boolean",
          label: "Ask for a photo of proof",
          default: false,
          personApproves: true,
        },
        position: { type: "number", label: "Order", min: 0, max: 1000, step: 1 },
      },
      seed: {
        illness: { name: "Illness or injury", longest: 3, unit: "months", free: true, proof: true },
      },
    },
    membership: {
      label: "Membership",
      plural: "Memberships",
      icon: "id-card",
      titleField: "title",
      description:
        "A member's membership: granted by the host when their subscription to a plan starts, " +
        "and moved with it (on trial, active, past due, paused, ended). What it allows is the " +
        "plan's as it was at the start.",
      place: { key: "people", order: 31 },
      fields: {
        title: { type: "text", label: "Plan", readOnly: true },
        person: { type: "relation", label: "{Term:customer}", to: "person", readOnly: true },
        payer: {
          type: "relation",
          label: "Paid by",
          to: "person",
          readOnly: true,
          description: "Who pays: the {term:customer}, or someone paying for them (a parent).",
        },
        plan: { type: "relation", label: "Plan", to: "memberships.plan", readOnly: true },
        subscription: { type: "text", label: "Subscription", readOnly: true },
        uses: { type: "number", label: "Classes per period", readOnly: true },
        per: {
          type: "select",
          label: "Per",
          readOnly: true,
          options: PER,
        },
        ...limits(true),
        sessionUses: { ...TAKES.sessionUses, readOnly: true },
        ...worksAtFields({ readOnly: true }),
        from: { type: "datetime", label: "From", readOnly: true },
        until: {
          type: "datetime",
          label: "Until",
          readOnly: true,
          description: "When it stops: set when it is ending, has ended, or a payment is failing.",
        },
        status: {
          type: "select",
          label: "Status",
          track: "timeline",
          options: [
            { value: "trialing", label: "On trial" },
            { value: "active", label: "Active" },
            { value: "past_due", label: "Past due" },
            { value: "unpaid", label: "Unpaid" },
            { value: "paused", label: "Paused" },
            { value: "ended", label: "Ended" },
          ],
        },
      },
      worksAt: { ...WORKS_AT_FIELDS, follows: "plan" },
      states: { field: "status", initial: "active", moves: followMoves },
      // Holding one is having been here, and being on its plan (stage 170, ADR 2300).
      joined: { person: "person", live: RUNNING, until: "until", plan: "plan" },
      // A member reads their own; a parent or guardian staff linked to a child reads the child's
      // too, read only (ADR 0540): what the child has left to book with.
      customer: {
        field: "person",
        guardians: {},
        read: [
          "person",
          "title",
          "plan",
          "uses",
          "per",
          "classTypes",
          "weekdays",
          "fromMinute",
          "untilMinute",
          ...WORKS_READS,
          "from",
          "until",
          "status",
        ],
        write: [],
      },
      allowance: {
        holds: {
          person: "person",
          uses: "uses",
          per: { field: "per" },
          from: "from",
          until: "until",
          // Past due keeps everything while the provider retries (decision 4), up to `until`.
          live: ["trialing", "active", "past_due"],
          // An unlimited plan: empty uses is unlimited here, and only here.
          emptyIsUnlimited: true,
          spendsOn: [...SPENDS_ON, SPENDS_ON_ROOMS],
          // The plan's own booking window (ADR 2130), for as long as they hold it.
          windows: {
            opensDays: "plan.opensDays",
            closesMinutes: "plan.closesMinutes",
            repeats: "plan.repeatsClasses",
            makeUps: "plan.makeUps",
          },
        },
      },
      timelineLinks: ["person"],
      indexes: [["person"], ["plan"], ["subscription"], ["status"]],
    },
    passtype: {
      label: "Pass type",
      plural: "Pass types",
      icon: "ticket",
      titleField: "title",
      // So many classes, or so many days, or both.
      requireOneOf: [["uses", "validDays"]],
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New pass type", fields: ["title", "price", "uses", "validDays"] },
      description:
        "A pass bought once: a class pack of N that expires, a day pass for so many days in a row, " +
        "a drop-in (a pass of one), or an intro offer, one per person.",
      place: { key: "people", order: 32 },
      ages: AGES,
      // And by who they are: new here, with proof, a local, a family (stage 170, ADR 2300).
      whoCan: WHO_CAN_FIELDS,
      // A level or a skill they have first (stage 157, ADR 2170): the member, never the payer.
      needs: NEEDS,
      fields: {
        title: { type: "text", label: "Title", required: true },
        summary: { type: "text", label: "What it gives, in a line" },
        description: { type: "text", label: "Description" },
        price: { type: "currency", label: "Price", required: true, byLocation: true },
        uses: {
          type: "number",
          label: "Classes",
          description: "Empty: as many as they like, for its days.",
          min: 1,
          max: 1000,
          step: 1,
        },
        validDays: {
          type: "number",
          label: "Valid for (days)",
          min: 1,
          max: 3650,
          step: 1,
          description: "Counted from when its days start. Empty: it does not expire.",
        },
        startsOn: {
          type: "select",
          label: "Its days start",
          options: STARTS,
          description:
            "The day it's bought, or picked; the first booking; the first visit; or the day staff " +
            "start it. It ends at the end of its last day. Empty: from the minute it is bought.",
        },
        startWithinMonths: {
          type: "number",
          label: "Must start within (months)",
          min: 1,
          max: 60,
          step: 1,
          description: "When its days start later than the day it's bought. Empty: no limit.",
        },
        firstDayAhead: {
          type: "number",
          label: "They pick the first day, up to (days ahead)",
          min: 0,
          max: 365,
          step: 1,
          description: "When its days start the day it's bought. Empty: it starts that day.",
        },
        ...limits(false, PASS_COVERS),
        rooms: {
          type: "relation",
          label: "Rooms",
          to: "bookings.room",
          many: true,
          description: "The rooms it pays for, when it pays for rooms. Empty: every one.",
        },
        ...worksAtFields(),
        ...TAKES,
        ...MAKE_UPS,
        ...WINDOW,
        ...ageFields(),
        ...whoCanFields(),
        ...needsField(),
        onePerPerson: {
          type: "boolean",
          label: "Intro offer: one per person",
          description:
            "A person buys one of these once, across every pass type marked so, signed in.",
        },
        onceEveryMonths: {
          type: "number",
          label: "They may have another after (months)",
          min: 1,
          max: 120,
          step: 1,
          description: "For an intro offer, counted from when they had one. Empty: once, for good.",
        },
        suggestPlan: {
          type: "relation",
          label: "Plan to suggest before it ends",
          to: "memberships.plan",
          description:
            "Three days before the pass ends, its {term:customer} is emailed this plan, once. " +
            "Empty: nothing is sent.",
        },
        status: { type: "select", label: "Status", default: "draft", options: ON_SALE },
      },
      worksAt: WORKS_AT_FIELDS,
      public: {
        read: [
          "title",
          "summary",
          "description",
          "price",
          "uses",
          "validDays",
          "startsOn",
          "startWithinMonths",
          "firstDayAhead",
          "covers",
          "sessionUses",
          "classTypes",
          "weekdays",
          "fromMinute",
          "untilMinute",
          ...WORKS_READS,
          ...WHO_READS,
          "onePerPerson",
          "onceEveryMonths",
          "opensDays",
          "closesMinutes",
        ],
        when: { field: "status", in: ["on_sale"] },
      },
      sellable: {
        price: "price",
        // Used in person, so it may be paid for in the app (stage 171, ADR 2310).
        usedIn: "in_person",
        tax: GYM_DUES,
        grants: {
          object: "pass",
          set: {
            person: "order.person",
            passtype: "item",
            title: "line.title",
            order: "order",
            uses: "item.uses",
            covers: "item.covers",
            services: "item.services",
            classTypes: "item.classTypes",
            weekdays: "item.weekdays",
            fromMinute: "item.fromMinute",
            untilMinute: "item.untilMinute",
            sessionUses: "item.sessionUses",
            starts: "item.startsOn",
            days: "item.validDays",
            worksAt: "item.worksAt",
            locations: "item.locations",
            free: "free",
          },
          void: "void",
          valid: {
            from: "from",
            until: "until",
            days: "item.validDays",
            starts: "item.startsOn",
            startWithin: "item.startWithinMonths",
            firstDay: "item.firstDayAhead",
          },
        },
        onePerPerson: "onePerPerson",
        // Then again after so many months (stage 187, ADR 2471).
        onceEvery: "onceEveryMonths",
        // In the finance reports (ADR 0792, decision 4): earned class by class as the pass is
        // used, the rest when it expires.
        finance: { category: { key: "passes", label: "Class passes" }, earned: "per_use" },
      },
      agreements: { ...BUYING, inlineStep: true },
    },
    pass: {
      label: "Pass",
      plural: "Passes",
      icon: "ticket-check",
      titleField: "title",
      description:
        "A {term:customer}'s pass: granted by a paid order (or given by staff), with its classes and its " +
        "expiry. Voided when its order is refunded in full; classes already taken stay taken.",
      place: { key: "people", order: 33 },
      fields: {
        title: { type: "text", label: "Pass", readOnly: true },
        person: { type: "relation", label: "{Term:customer}", to: "person", readOnly: true },
        passtype: {
          type: "relation",
          label: "Pass type",
          to: "memberships.passtype",
          readOnly: true,
        },
        order: { type: "text", label: "Order", format: "order", readOnly: true },
        uses: { type: "number", label: "Classes", readOnly: true },
        ...limits(true, PASS_COVERS),
        ...worksAtFields({ readOnly: true }),
        sessionUses: { ...TAKES.sessionUses, readOnly: true },
        starts: { type: "select", label: "Its days start", options: STARTS, readOnly: true },
        days: { type: "number", label: "Days", readOnly: true },
        from: {
          type: "datetime",
          label: "From",
          readOnly: true,
          description: "Empty until its days start.",
        },
        until: {
          type: "datetime",
          label: "Expires",
          readOnly: true,
          description: "Its last day. Before its days start: the last day they can.",
        },
        movedReason: { type: "text", label: "Why its days were moved", readOnly: true },
        source: {
          type: "select",
          label: "Where it came from",
          readOnly: true,
          default: "purchase",
          options: [
            { value: "purchase", label: "Bought" },
            { value: "staff", label: "Given by staff" },
          ],
        },
        // Taken free by its holder, or given with a plan (stage 187): it starts nobody's
        // membership here, so an offer for new people stays open to them.
        free: { type: "boolean", label: "Free", readOnly: true },
        reason: { type: "text", label: "Why it was given or voided", readOnly: true },
        ...anywayFields(),
        status: {
          type: "select",
          label: "Status",
          track: "timeline",
          options: [
            { value: "active", label: "Active" },
            { value: "void", label: "Void" },
          ],
        },
      },
      worksAt: { ...WORKS_AT_FIELDS, follows: "passtype" },
      states: {
        field: "status",
        initial: "active",
        moves: [
          // A full refund of its order (the host), or a person on the staff with this pack's
          // permission (`voidPass`, a person only); never a customer.
          { from: "active", to: "void", by: ["host"], tools: ["voidPass"], final: true },
        ],
      },
      // So is a pass, but one refunded or given in error (stage 170, ADR 2300).
      joined: {
        person: "person",
        states: ["active"],
        live: ["active"],
        until: "until",
        unless: "free",
      },
      // The pass type's ages (stage 144, ADR 2041), today, for a pass staff give by hand; a bought
      // one was asked when its order started.
      agesOf: { person: "person", of: "passtype", enter: ["active"], anyway: "anywayRules" },
      // A pass given by staff by hand (givePass) starts a pass as buying one does: the same point,
      // asked by the engine when a caller makes one (stage 44, ADR 0644). A pass a paid order
      // grants is the host's, asked when the order started.
      agreements: { ...BUYING, enter: ["active"], person: "person", inlineStep: true },
      // As a membership: their own, and a linked child's for a guardian, read only (ADR 0540).
      customer: {
        field: "person",
        guardians: {},
        read: [
          "person",
          "title",
          "passtype",
          "uses",
          "classTypes",
          "weekdays",
          "fromMinute",
          "untilMinute",
          "covers",
          "sessionUses",
          "starts",
          "days",
          ...WORKS_READS,
          "from",
          "until",
          "source",
          "status",
        ],
        write: [],
      },
      allowance: {
        holds: {
          person: "person",
          uses: "uses",
          per: "total",
          from: "from",
          until: "until",
          live: ["active"],
          // A day pass: as many as they like, for its days.
          emptyIsUnlimited: true,
          // Its days start when the pass type says (stage 182, ADR 2420).
          starts: { on: "starts", days: "days" },
          spendsOn: [...SPENDS_ON, SPENDS_PASS_ON_ROOMS],
          // The plan's own booking window (ADR 2130), for as long as they hold it.
          windows: {
            opensDays: "passtype.opensDays",
            closesMinutes: "passtype.closesMinutes",
            repeats: "passtype.repeatsClasses",
            makeUps: "passtype.makeUps",
          },
        },
      },
      timelineLinks: ["person"],
      indexes: [["person"], ["passtype"], ["order"], ["status"]],
    },
  },
  views: {
    activeMembers: {
      label: "Active members",
      object: "memberships.membership",
      filter: { field: "status", op: "eq", value: "active" },
      sort: { field: "from", direction: "desc" },
      columns: ["person", "title", "uses", "per", "from", "until"],
    },
    onTrial: {
      label: "On trial",
      object: "memberships.membership",
      filter: { field: "status", op: "eq", value: "trialing" },
      sort: { field: "from", direction: "desc" },
      columns: ["person", "title", "from", "until"],
    },
    pastDue: {
      label: "Past due",
      object: "memberships.membership",
      filter: { field: "status", op: "eq", value: "past_due" },
      sort: { field: "until", direction: "asc" },
      columns: ["person", "title", "payer", "until"],
    },
    paused: {
      label: "Paused",
      object: "memberships.membership",
      filter: { field: "status", op: "eq", value: "paused" },
      sort: { field: "from", direction: "desc" },
      columns: ["person", "title", "payer", "from"],
    },
    endingThisMonth: {
      label: "Ending this month",
      object: "memberships.membership",
      filter: {
        and: [
          { field: "until", op: "gte", value: { $relative: "now" } },
          { field: "until", op: "lt", value: { $relative: "startOfNextMonth" } },
        ],
      },
      sort: { field: "until", direction: "asc" },
      columns: ["person", "title", "status", "until"],
    },
    passesExpiringThisWeek: {
      label: "Passes expiring this week",
      object: "memberships.pass",
      filter: {
        and: [
          { field: "status", op: "eq", value: "active" },
          { field: "until", op: "gte", value: { $relative: "now" } },
          { field: "until", op: "lt", value: { $relative: "startOfNextWeek" } },
        ],
      },
      sort: { field: "until", direction: "asc" },
      columns: ["person", "title", "uses", "until"],
    },
    passesExpiringThisMonth: {
      label: "Passes expiring this month",
      object: "memberships.pass",
      filter: {
        and: [
          { field: "status", op: "eq", value: "active" },
          { field: "until", op: "gte", value: { $relative: "now" } },
          { field: "until", op: "lt", value: { $relative: "startOfNextMonth" } },
        ],
      },
      sort: { field: "until", direction: "asc" },
      columns: ["person", "title", "uses", "until"],
    },
  },
  recordTabs: {
    personMemberships: {
      label: "Memberships",
      on: "person",
      tab: "payments",
      view: {
        type: "table",
        object: "memberships.membership",
        relation: "person",
        columns: ["title", "status", "uses", "per", "from", "until"],
        sort: { field: "from", direction: "desc" },
      },
      order: 37,
    },
    personPasses: {
      label: "Passes",
      on: "person",
      tab: "payments",
      view: {
        type: "table",
        object: "memberships.pass",
        relation: "person",
        columns: ["title", "status", "uses", "source", "from", "until"],
        sort: { field: "from", direction: "desc" },
      },
      order: 38,
    },
  },
  // Giving or voiding a pass by hand: a person on the staff, with this permission, which admins
  // and members hold and a human admin may grant to anyone else (ADR 0449).
  // Saving a plan and its prices is the same: they are what people are charged (stage 151).
  grantable: ["memberships:passes", "memberships:plans"],
  // What a journey can start or stop on (stage 53, ADR 0802): the host records the last time each
  // member had each, in the write's batch. A trial that turns into a paid membership is not a
  // trial ended: that is the member joining. A payment caught up, or a pause ended, is neither.
  journeySignals: {
    started: {
      label: "Membership started",
      description: "A membership begins, on trial or paid.",
      object: "membership",
    },
    joined: {
      label: "Joined after a trial",
      description: "A trial becomes a paid membership.",
      object: "membership",
      enters: ["active"],
      from: ["trialing"],
      created: false,
    },
    ended: {
      label: "Membership ended",
      description: "A membership ends.",
      object: "membership",
      enters: ["ended"],
    },
    trialEnded: {
      label: "Trial ended without joining",
      description: "A trial stops without becoming a paid membership.",
      object: "membership",
      enters: ["past_due", "unpaid", "paused", "ended"],
      from: ["trialing"],
      created: false,
    },
    passStarted: {
      label: "Pass started",
      description:
        "A {term:customer} gets a pass: bought, or given by staff. Not one taken free, or that came " +
        "with a plan.",
      object: "pass",
      unless: "free",
    },
  },
  // What a business's rules are built from (stage 82, ADR 1020): "2 payments failed in a row",
  // "joined under 30 days ago". The host keeps what each reads; no SQL here.
  measures: {
    membershipState: {
      label: "Membership",
      description: "The state of their latest membership, or none.",
      shape: "state",
      object: "membership",
    },
    onTrial: {
      label: "On a trial",
      shape: "state",
      object: "membership",
      yes: ["trialing"],
    },
    daysSinceJoining: {
      label: "Days since joining",
      description: "Days since their membership started, or their trial became paid.",
      shape: "daysSince",
      signal: ["joined", "started"],
    },
    daysInState: {
      label: "Days in their membership's state",
      shape: "figure",
      figure: "daysInState",
      object: "membership",
      unit: { one: "day", other: "days" },
    },
    failedInRow: {
      label: "Payments failed in a row",
      description: "Failed attempts since their last paid invoice, the most of any membership.",
      shape: "figure",
      figure: "failedInRow",
      unit: { one: "payment", other: "payments" },
    },
    trialDaysLeft: {
      label: "Days until the trial ends",
      shape: "figure",
      figure: "trialDaysLeft",
      unit: { one: "day", other: "days" },
    },
    passClassesLeft: {
      label: "Classes left on a pass",
      shape: "figure",
      figure: "usesLeft",
      object: "pass",
      unit: { one: "class", other: "classes" },
    },
  },
  // Cooling off (stage 44 step 7, decision 11, ADR 0647): the business's own number, for every
  // plan. Off until a person sets it; what any law requires is the business's to confirm.
  settingsPlace: "people",
  settings: {
    plansUrl: {
      type: "text",
      label: "Where your plans are",
      description:
        "The page on your site with your plans (https), linked from the email sent before an " +
        "intro pass ends, when it is on your site (Settings → Routine email). Empty: no link.",
      personApproves: true,
    },
    bookUrl: {
      type: "text",
      label: "Where people book",
      description:
        "The page on your site where people book (https), linked from the email sent before a pass " +
        "runs out, when it is on your site (Settings → Routine email). Empty: no link.",
      personApproves: true,
    },
    // One payment day (stage 151, ADR 2112). It changes nothing for a member who has joined.
    payDay: {
      type: "select",
      label: "Payment day",
      description: "When members who join from now on are charged. A plan can have its own.",
      default: "joined",
      options: PAY_DAY_OPTIONS,
    },
    payWeekday: {
      type: "select",
      label: "Payment weekday",
      description: "For prices paid by the week, when everybody pays on the same day.",
      options: WEEKDAYS,
    },
    payDate: {
      type: "number",
      label: "Payment date",
      description: "For prices paid by the month or year, when everybody pays on the same day.",
      min: 1,
      max: 28,
    },
    payFirst: {
      type: "select",
      label: "The first payment is",
      description: "What someone pays when they join before the shared payment day.",
      default: "days",
      options: PAY_FIRST_OPTIONS,
    },
    showAs: {
      type: "select",
      label: "Show prices as",
      description: "What members see on a new plan. Each plan can change it.",
      default: "weeks",
      options: SHOW_AS,
    },
    leavingOn: {
      type: "boolean",
      label: "Notice and leaving fees",
      description:
        "Off, nobody who joins is asked for notice or a leaving fee, whatever a plan says. Ask a " +
        "lawyer before you turn this on: contracts, notice and leaving fees have rules that differ " +
        "by place. It counts for people who join after you turn it on.",
      default: false,
      personApproves: true,
    },
    contractTellDays: {
      type: "number",
      label: "Tell people before a contract ends (days)",
      description:
        "They get an email with the day it ends, what happens next, the price and how to change " +
        "it. 0: no email.",
      default: 30,
      min: 0,
      max: 90,
      step: 1,
      personApproves: true,
    },
    startWithin: {
      type: "number",
      label: "People can start up to (days after joining)",
      description: "They choose the day when they join. 0: they start the day they join.",
      default: 30,
      min: 0,
      max: 90,
      step: 1,
    },
    coolingOffDays: {
      type: "number",
      label: "Cooling-off period (days)",
      description:
        "A new member may end their membership within this many days of joining, counted to " +
        "the end of the last day, for a full refund of what they paid; each refund is approved " +
        "by a person who may refund. Not for passes, or for members moving over with a " +
        "continuation offer; once per member. A joining fee marked as kept on its plan is not " +
        "given back. 0: none. Say it in your membership terms; " +
        "whether a law asks for one, and how long, is for your lawyer. Shortening it never " +
        "shortens the period of someone who joined before.",
      default: 0,
      // A paper states it as {cooling off time} (stage 179, ADR 2392).
      says: { name: "cooling off time", as: "days" },
      min: 0,
      max: 30,
      personApproves: true,
    },
  },
  routineMail: membershipsRoutineMail,
  automations: membershipsAutomations,
  tools: {
    plans,
    passTypes,
    buy,
    buyPlan,
    takePass,
    mine,
    holdings,
    givePass,
    voidPass,
    savePassType,
    movePass,
    staffPlans,
    savePlan,
    roomPlans,
    roomPlansSave,
  },
  dashboards: membershipsDashboards,
  // Staff screens in the product's admin (stage 47, ADR 0660): a person's memberships and passes,
  // a tab on the Person, for whoever may read them and give and void a pass by hand (any member
  // of staff; a viewer reads no further than the record page).
  screens: {
    holdings: {
      label: "What they hold",
      block: "memberships-staff-holdings",
      export: "PersonMemberships",
      width: "standard",
      skeleton: "list",
      opens: ["holdings", "givePass", "movePass"],
      record: { object: "person", as: "personId", tab: "overview" },
    },
    // The memberships that need someone (stage 96 step 9): failing payments, first payments not
    // made, memberships set to end and paused ones, grouped, for the staff who look after them.
    queue: {
      // Named by what it holds, beside the Memberships list in the same place (as To review is).
      label: "To sort",
      block: "memberships-queue",
      export: "MembershipsQueue",
      width: "wide",
      skeleton: "table",
      place: { key: "people", order: 20 },
      opens: ["holdings"],
    },
    // The plans and the passes, and the plan editor (stage 151): `?record=` a plan's id opens it,
    // `new` a new one.
    plans: {
      label: "Plans and passes",
      block: "memberships-plan-editor",
      export: "PlansAndPasses",
      width: "wide",
      skeleton: "table",
      place: { key: "people", order: 30 },
      opens: ["staffPlans", "savePlan", "savePassType"],
    },
    // What a pass type needs first, on its own page (stage 157); a plan's is in the plan editor.
    passTypeNeeds: {
      label: "Who can have it",
      block: "memberships-plan-editor",
      export: "PassTypeNeeds",
      width: "narrow",
      skeleton: "form",
      writes: ["memberships.passtype"],
      record: {
        object: "memberships.passtype",
        as: "passTypeId",
        tab: "overview",
        covers: [NEEDS.field],
      },
    },
  },
  // Its section of My account (stage 48, ADR 0710): a member's memberships and passes, and a linked
  // child's (both open to guardians), shown once they or the child hold one.
  portal: {
    memberships: {
      label: "Memberships and passes",
      web: { block: "memberships-mine", export: "MyMemberships" },
      native: { block: "memberships-native-mine", export: "MyMembershipsScreen" },
      order: 20,
      has: ["memberships.membership", "memberships.pass"],
    },
  },
});
