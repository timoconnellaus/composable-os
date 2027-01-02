// Bookings (stage 31a; ADRs 0504, 0520 and 0553): a gym's or studio's timetable and the
// bookings members make on it. Staff set a weekly timetable once (series), the host makes each
// week's classes from it, and members book and cancel them on the web and in the app.
//
// Everything that is a rule is the host's, declared here as behaviours (ADR 0404):
//   - a series makes its classes ahead in local time across clock changes (`recurring`, ADR 0500),
//     never less far ahead than the longest booking window a class type sets (`horizonAtLeast`),
//     never on a closure's dates, and never over what staff changed by hand on a class (a coach
//     swapped stays swapped while the series' new room or time still reaches it, ADR 0620);
//   - a class has places (`capacity`), and a booking holds one by its state (`claims`, ADR 0501),
//     refused by the database past the places, for every actor;
//   - one live booking per Person per class (`unique`, ADR 0502);
//   - when a customer may book (from the class type's "opens" days before, else the
//     organisation's; until its "closes" minutes before) and cancel in time (until its "late from"
//     minutes before; late until the start; then not at all), and which class types only staff
//     book, are windows and staff-only rules on the booking's states (ADR 0503), worked out from
//     the class type's own value or the organisation's setting (ADR 0505). A member's "cancel" is
//     a requested move the host resolves to `cancelled` or `late_cancelled` by its clock;
//   - a booking entering `booked` spends a use of its Person's membership or pass and an in-time
//     cancel gives it back (`allowance`, ADRs 0493 and 0494), unless staff booked it paid at the
//     desk (`waived`, ADR 0506). The holders are the Memberships pack's (stage 32b);
//   - a member joins a full class's waitlist, spending nothing; a place given back before the
//     class type's "waitlist stops" time goes to the waitlist in the same batch, and the host
//     moves the first waiter in, spending their use then, or passes them over when nothing they
//     hold can pay (`claims.waitlist`, ADR 0520; step 5). A business may have it ask the next
//     person, or tell everyone, instead (waitlist.ts; stage 165, ADR 2250);
//   - a visitor, or a member with nothing to spend, pays for one class on the web (a drop-in,
//     decision 8): the host makes the booking held while its order is unpaid, priced from the
//     class type's drop-in price or the organisation's, booked when the payment is verified and
//     released when the order expires; a paid drop-in cancelled in time or by the gym owes the
//     money back, which a person approves (`sellable.moves`, ADR 0560; step 8);
//   - members read the timetable and how many places are left, never who is booked (decision 13);
//   - a coach ticks names from an hour before the class (a window that binds staff, ADR 0551);
//     of two ticks at once one is made (ADR 0437); 30 minutes after a class ends, the host makes
//     its still-booked bookings no-shows, only if someone on it was ticked (`states.after`,
//     ADR 0550). A no-show keeps its use;
//   - staff move a booking to another class by making the new one (`movedFrom`): the old one is
//     moved, its place given back and its use spent again on the new one, in one batch, refused
//     whole when the new class is full or the use cannot be spent (ADRs 0493 and 0551);
//   - staff cancel a class (a person's act, or a person approves an AI's request, ADR 0552), and
//     every booked, waiting and held booking of it is cancelled in the same batch (ADR 0507);
//   - the coach role (`roles`, ADR 0436): the day's classes, their lists, and ticking names;
//   - a class is its coach's shift (`staffed`, stage 45, ADR 0621): one staff account is never
//     on two overlapping shifts, refused by the database for every writer, and a write of a
//     class answers its warnings (the coach away or not qualified, a class with no coach).
//   - a class takes its room while it is on, when the room takes one booking at a time
//     (`occupies`, stage 49, ADR 0765): a second class in it at an overlapping time is refused by
//     the database for every writer; a series' date that would clash is made with no room.
//   - appointments (stage 49 step 5, ADR 0764): one-to-one sessions of a service with a coach,
//     booked by staff for a client. An appointment is its coach's shift (`staffed`), so a coach is
//     never on a class, a duty and an appointment at once, the service's buffer kept free around
//     it (claim margins, ADR 0760), and it must have a coach with a staff account (ADR 0760). It
//     takes a private room the service needs (`occupies`, ADR 0765): the first free one, chosen
//     by the host when staff name none. Its client is kept off the roster and the feed (ADR 0761).
//     Booked, it spends a use of a pass or membership that covers the service, unless staff mark
//     it paid at the desk (`allowance`, `waived`, ADR 0506); a cancel before the service's "late
//     from" gives it back; a late cancel and a no-show keep it, with no fee (decision 1), until a
//     person excuses it. 30 minutes after it ends, the host marks one nobody marked as attended.
// The tools in tools.ts compose the host's operations and add no rules of their own. The messages
// in automations.ts (step 9, ADR 0572) email members and their guardians through the email-send
// gatekeeper on what the host did: booked, moved in, passed over, a place free after the cut-off,
// a class changed or cancelled by the gym, the reminder before a class (a date-relative trigger
// in minutes, ADR 0570) with an add-to-calendar file (ADR 0571), a drop-in's refund made; and
// tell staff of a class whose list was not taken. They write nothing.
import {
  AGES,
  AGES_ADULT,
  AGES_ADULT_READS,
  adopt,
  adultFields,
  adultGearField,
  adultWithFields,
  ageFields,
  anywayFields,
  archetypes,
  cancelRuleFields,
  defineExtension,
  GEAR,
  GEAR_CHOICES,
  gearChoiceFields,
  gearFields,
  knowField,
  memberPlansField,
  memberPriceField,
  NEEDS,
  needsField,
} from "@composable-os/sdk";
import { setAdult, withAdult } from "./adults.ts";
import { askTools } from "./ask-tools.ts";
import { askObject } from "./asks.ts";
import { bookingsAutomations } from "./automations.ts";
import { bringTools } from "./bring.ts";
import {
  bookingLateFrom,
  cancelSettings,
  classCancelRule,
  classTypeCancelFields,
  lateFrom,
} from "./cancelling.ts";
import { coachPageTools } from "./coach-pages.ts";
import { bookingsDashboards } from "./dashboards.ts";
import {
  FREE_CLASS_FIELDS,
  FREE_CLASS_SPEC,
  freeClassSettings,
  freeClassTools,
} from "./free-class.ts";
import { makeUpTools } from "./make-up-tools.ts";
import { MAKE_UP_FIELDS, MAKE_UP_SPEC, makeUpObjects, makeUpSettings } from "./make-ups.ts";
import { missTools } from "./misses.ts";
import { nextClasses } from "./next-class.ts";
import {
  callOff,
  checkInCloses,
  classCoach,
  classKeeps,
  classTypeDayFields,
  daySettings,
  GIVEN_AWAY,
  GIVEN_AWAY_STATES,
  GONE_STATES,
  giveAwayMoves,
  listOpens,
  NO_SHOW_GIVEN,
} from "./on-the-day.ts";
import { onTheDayTools, stoppedObject } from "./on-the-day-tools.ts";
import { oneToOneObjects } from "./one-to-one-objects.ts";
import {
  oneToOneCancelRule,
  oneToOneExtraFields,
  oneToOneGives,
  oneToOneLateFrom,
  oneToOneMoveUntil,
  oneToOneRuleFields,
  PAIR_PRICE,
} from "./one-to-one-rules.ts";
import { memberOneToOneTools } from "./one-to-ones.ts";
import { coachAskAutomations, coachAskTools } from "./one-to-ones-asks.ts";
import { coachOneToOneTools } from "./one-to-ones-coach.ts";
import { coverTools } from "./one-to-ones-cover.ts";
import { reviewAutomations, reviewObject, reviewTools } from "./one-to-ones-reviews.ts";
import { oneToOneSetupTools } from "./one-to-ones-setup.ts";
import { weeklyAutomations, weeklyOneToOneTools } from "./one-to-ones-weekly.ts";
import { payWith } from "./pay-with.ts";
import {
  bookDates,
  change,
  changeOptions,
  repeatFollow,
  repeatFor,
  repeatSet,
  repeatSetFor,
  repeatSkip,
  repeatStop,
  repeatStopFor,
  repeats,
  repeatsFor,
} from "./repeats.ts";
import { ROOM_READ, roomBookingFields, roomObjects } from "./room-objects.ts";
import { memberRoomTools } from "./rooms.ts";
import { roomSetupTools } from "./rooms-setup.ts";
import { staffRoomTools } from "./rooms-staff.ts";
import { bookingsRoutineMail } from "./routine-mail.ts";
import { STREAM_COLOUR_OPTIONS, STREAM_ICON_OPTIONS } from "./streams.ts";
import {
  book,
  bookAppointment,
  bookFor,
  buy,
  cancel,
  cancelAppointment,
  cancelAppointmentByUs,
  cancelClass,
  cancelFor,
  careOf,
  classAdd,
  classGet,
  classList,
  classMove,
  classOnce,
  classTimes,
  closeGym,
  day,
  dayLocations,
  excuseAppointment,
  family,
  findPeople,
  freeSessionTakeOff,
  going,
  joinLink,
  leaveWaitlist,
  markAll,
  markAppointment,
  markAttended,
  markNoShow,
  mine,
  move,
  moveAppointment,
  openGym,
  reassignAppointment,
  returnUse,
  roster,
  screenClasses,
  staffMemberDay,
  streams,
  timetable,
  undoAttended,
} from "./tools.ts";
import {
  PLACE_BELL,
  placeBell,
  WAITLIST_READ,
  waitlistBookingFields,
  waitlistSettings,
  waitlistSpec,
  waitlistTypeFields,
} from "./waitlist.ts";
import {
  answerFreePlace,
  moveUpWaitlist,
  offerPlace,
  tellMeIfPlaceOpens,
} from "./waitlist-tools.ts";

/**
 * Who a class type is for, which whoever may book it reads: its ages and the adult with a child
 * (ADRs 2041 and 2270), what it needs first (ADR 2170), whether a place is asked for (ADR 2172) and
 * whether people can come to watch.
 */
const WHO_READS = [
  ...AGES_ADULT_READS,
  NEEDS.field,
  "askFirst",
  "turnUp",
  "watchers",
  "watchersNote",
];
/** Who comes with a child, on a booking and a weekly booking of one (stage 167). */
const WITH = ["adult", "adultName", "adultGear", "ticked"] as const;

/** Weekday values a series' `weekdays` uses (ADR 0500). */
const WEEKDAYS = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday" },
  { value: "thu", label: "Thursday" },
  { value: "fri", label: "Friday" },
  { value: "sat", label: "Saturday" },
  { value: "sun", label: "Sunday" },
];

/** A booking's states (spec 31, "Booking states"). */
const BOOKING_STATES = [
  { value: "booked", label: "Booked" },
  { value: "pending", label: "Held while paying" },
  { value: "waiting", label: "Waiting" },
  { value: "left", label: "Left the waitlist" },
  { value: "cancelled", label: "Cancelled" },
  { value: "late_cancelled", label: "Cancelled late" },
  { value: "excused", label: "Cancelled, class given back" },
  { value: "attended", label: "Attended" },
  { value: "no_show", label: "No-show" },
  { value: "no_show_excused", label: "No-show, class given back" },
  { value: "cancelled_by_us", label: "Cancelled by the {term:business}" },
  // Taken by a suspension, the use kept (stage 180, ADR 2401). Never why: every coach reads it.
  { value: "lost", label: "Lost while on hold" },
  { value: "moved", label: "Moved" },
  { value: "expired", label: "Expired" },
  ...GIVEN_AWAY_STATES,
];

/** Cancelled with a class the gym cancels: each booking holding a place or a use, or waiting. */
const FOLLOW_CANCEL = [
  "booked",
  "waiting",
  "pending",
  "attended",
  "no_show",
  "late_cancelled",
  NO_SHOW_GIVEN,
  "lost",
];

/** A booking that holds or waits for a place, and so counts as the Person's one for its class. */
const ACTIVE = ["pending", "booked", "waiting", "attended", "no_show"];

/** While either is on, customers do not book its classes themselves (stage 157, ADR 2172). */
const NOT_THEIRS_TO_BOOK = [
  "class.classType.staffOnly",
  "class.classType.askFirst",
  "class.classType.turnUp",
];

/** When a customer may book, and when a cancel is late, from the class type or the org. */
const opens = {
  at: "class.startsAt",
  // A plan's days, or those of people paying per class, stand beside the class type's own, and the
  // longest window of what someone holds wins (ADR 2130). Memberships names the plan's.
  daysBefore: {
    field: "class.classType.opensDays",
    setting: "opensDays",
    held: "opensDays",
    unheld: "payPerClassOpensDays",
  },
  // At a clock time ("8:00 am"), or, empty, at the class's own time of day.
  atMinute: { field: "class.classType.opensMinute", setting: "opensMinute" },
  zone: "class.timezone",
};
const closes = {
  at: "class.startsAt",
  minutesBefore: {
    field: "class.classType.closesMinutes",
    setting: "closesMinutes",
    held: "closesMinutes",
    unheld: "payPerClassClosesMinutes",
  },
};
/**
 * Until when a place is asked for: as booking closes for anyone. How early is not limited: what a
 * person holds may open booking sooner for them (ADR 2130), and an ask spends nothing to say so.
 */
const asksClose = {
  at: "class.startsAt",
  minutesBefore: { field: "class.classType.closesMinutes", setting: "closesMinutes" },
};

/** An appointment's states (stage 49, "Appointment states"). */
const APPOINTMENT_STATES = [
  { value: "booked", label: "Booked" },
  { value: "pending", label: "Held while paying" },
  { value: "unpaid", label: "Not paid yet" },
  { value: "cancelled", label: "Cancelled" },
  { value: "late_cancelled", label: "Cancelled late" },
  { value: "excused", label: "Cancelled, session given back" },
  { value: "attended", label: "Attended" },
  { value: "no_show", label: "No-show" },
  { value: "cancelled_by_us", label: "Cancelled by the business" },
  { value: "lost", label: "Lost while on hold" },
  { value: "moved", label: "Moved" },
  { value: "expired", label: "Expired" },
];

/** The scheduled archetype's parts under a class's and an appointment's own field names. */
const SCHEDULED_FIELDS = { starts: "startsAt", ends: "endsAt", zone: "timezone" };

/** A class: its coach on the class itself, in its room; its own states, named as the archetype's. */
const CLASS_SCHEDULED = archetypes.scheduled({
  object: "bookings.class",
  type: { to: "bookings.classtype", label: "Class type" },
  staff: { one: "staffMember" },
  room: "room",
  // Left empty, the organisation's zone (ADR 0460): a class always has one.
  zoneRequired: true,
  fields: { ...SCHEDULED_FIELDS, type: "classType" },
  states: { scheduled: "scheduled", done: "done", cancelled: "cancelled" },
});

/**
 * An appointment: every one of its eleven states plays one of the archetype's three (held while
 * paying, not paid yet and booked are scheduled; attended and no-show are done, its time spent;
 * the rest, moved and expired among them, are cancelled); its own moves and windows.
 */
const APPOINTMENT_SCHEDULED = archetypes.scheduled({
  object: "bookings.appointment",
  type: { to: "bookings.service", label: "Service" },
  staff: { one: "staffMember" },
  room: "room",
  zoneRequired: true,
  fields: { ...SCHEDULED_FIELDS, type: "service" },
  states: {
    booked: "scheduled",
    pending: "scheduled",
    unpaid: "scheduled",
    attended: "done",
    no_show: "done",
    cancelled: "cancelled",
    late_cancelled: "cancelled",
    excused: "cancelled",
    cancelled_by_us: "cancelled",
    lost: "cancelled",
    moved: "cancelled",
    expired: "cancelled",
  },
});

/**
 * An appointment takes its coach's time and its room in these states: held while paying, not paid
 * yet, booked, and after it (a coach who waited for a no-show was there, and pay counts it).
 */
const APPOINTMENT_LIVE = ["pending", "unpaid", "booked", "attended", "no_show"];

/** When a customer may book an appointment, and when a cancel is late, from the service or org. */
const appointmentOpens = {
  at: "startsAt",
  daysBefore: { field: "service.opensDays", setting: "appointmentOpensDays" },
  zone: "timezone",
};
const appointmentCloses = {
  at: "startsAt",
  minutesBefore: { field: "service.closesMinutes", setting: "appointmentClosesMinutes" },
};
/** Attended and no-show may be corrected, one into the other, for 7 days after the end. */
const correctable = { at: "endsAt", minutesBefore: -10_080 };

/** Where it is (stage 168, ADR 2285): filled by the host while there is one location. */
const LOCATION = {
  type: "relation",
  label: "Location",
  to: "location",
  required: true,
  description: "Where it is held. The room's, when it has one.",
} as const;

/** What a customer reads of a class: on the public timetable, and of a class they booked. */
const CLASS_READ = [
  "title",
  "classType",
  "startsAt",
  "endsAt",
  "timezone",
  "room",
  "staffMember",
  "notes",
  "state",
  "location",
  // Stage 154: why it was cancelled, as members read it; who usually takes it, when a stand-in
  // does; where it moves in the wet; its labels; and whether it is joined online. Never the online
  // link, which only somebody booked is given (the booking's `gives`), nor staff's own reason.
  "membersReason",
  "usualStaffMember",
  "wetPlace",
  "labels",
  "online",
];

/** Where a class is taken (stage 154): in the room, there or online, or online alone. */
const ONLINE = [
  { value: "in_person", label: "Here" },
  { value: "also", label: "Here or online" },
  { value: "only", label: "Online only" },
];

/** The class's own answer, else its class type's: whether it is joined online, and its link. */
const ONLINE_MODE = ["class.online", "class.classType.online"];
const ONLINE_LINK = ["class.onlineLink", "class.classType.onlineLink"];

/** The gym's labels on a class type or a class. */
const labelsField = (description: string) => ({
  type: "relation" as const,
  label: "Labels",
  to: "bookings.label",
  many: true,
  description,
});

/** What anyone reads of a service they may book (stage 152): never its rooms or buffers. */
const SERVICE_READ = [
  "title",
  "description",
  "photo",
  "length",
  "price",
  "memberPrice",
  "uses",
  "payThere",
  "whoBooks",
  "video",
  "notHere",
  // Whether two can come, and what each then pays (stage 174).
  "forTwo",
  "pairPrice",
  "pairSplit",
  NEEDS.field,
];

/** How many uses of a pass or membership a booking spends. */
const usesOf = (description: string) => ({
  type: "number" as const,
  label: "Sessions it uses",
  description,
  min: 1,
  max: 20,
  step: 1,
  personApproves: true,
});

// A booking rule is a person's to change (spec 31: "Change the booking rules: a person only"):
// set by the assistant, an MCP client, an automation or extension code, it waits for a person's
// approval (`personApproves`, ADR 0507).
/** Where a class type, a one to one and a room keep what to bring (stage 179, ADR 2390). */
const BRING = { gear: "gear", know: "goodToKnow" } as const;

const bringFields = () => ({
  gear: {
    type: "relation" as const,
    label: "Gear",
    to: "bookings.gear",
    many: true,
    description: "What people need for it. They say how they have each while they book.",
  },
  goodToKnow: knowField(),
});

const minutes = (label: string, description: string) => ({
  type: "number" as const,
  label,
  description,
  min: 0,
  max: 10_080,
  step: 1,
  personApproves: true,
  // A location may have its own (stage 168, ADR 2280): the host reads it wherever the rule is asked.
  byLocation: true,
});

/** The plans a price for people on a plan is for. A person approves it, as they do the price. */
const PRICE_PLANS = {
  memberPlans: { ...memberPlansField("memberships.plan").memberPlans, personApproves: true },
} as const;

export default defineExtension({
  id: "bookings",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Bookings",
  description:
    "A timetable of classes made from weekly series, rooms and {term:staffmembers}, and the bookings {term:customers} " +
    "make and cancel within the {term:business}'s rules, by class type.",
  permissions: {
    // person.get / person.createWith: a booking's person on a class list, and a walk-in staff book.
    read: ["person"],
    write: ["person"],
    // record.*, my.* and state.resolve are not listed: they are granted by object (Bookings'
    // own, and the read and write lists above), and a listed one would reach every object.
    // duplicate.check: a walk-in is checked against the People on file before one is made.
    // waitlist.position: where a waiter stands in the queue (a member: their own only).
    // me.family: the member's own id, and the children staff linked to them (ADR 0540).
    // order.startHeld: a drop-in, the booking made with its order by the host (ADR 0560).
    // The messages (automations.ts): order.get (whether a drop-in was paid), extensionSettings.list
    // (the waitlist's cut-off), notification.send (staff told of a class whose list was not
    // taken); person.link.list, a child's live guardians on staff's screens. routine-mail, the
    // members' email (routine-mail.ts, ADR 0590: the host decides who it goes to and what it
    // says), sent from the email-send connection a person binds to each automation; storage,
    // which class changes are still to be told (several edits within two minutes make one email).
    // staffing.free: who is free for a service at a time, for "any coach" when staff book an
    // appointment (stage 49, ADR 0763); staffing.week: a coach's duties beside their classes and
    // appointments on the coach's day (ADR 0626), as the roster shows them to the reader.
    // agreement.listHealthNotes: the "health note" mark beside a name on a class list (stage 44,
    // decision 18), a yes or no per Person on the class's bookings (the host reads them) and
    // nothing of the form; the host gives it only when a person called the tool themselves.
    // care.listMarks and person.careOnList (stage 178): who does not want photos, who still has to
    // sign, and whom to call for one person on the list when a member of staff presses for it.
    // person.may: the "on hold" mark beside a name on a class list (stage 146), never why.
    // outside.classes: the day's classes in the booking system's loaded timetable, for the classes
    // view on a screen (stage 83 step 5, decision 17): times, names and coaches' first names only.
    operations: [
      "order.onPlan",
      "order.startHeld",
      // Giving up a place held to be paid for in the app, when they pick another (stage 171).
      "order.letGo",
      "public.list",
      "public.get",
      "capacity.get",
      // When this person may book a class, and which limits it would pass; who a class's new time
      // puts in two classes at once (stage 153, ADRs 2130 and 2131).
      "capacity.entry",
      "capacity.clashes",
      // Who is going to a class, of those who chose to be on class lists (ADR 2160).
      "circle.going",
      // Whether someone may repeat a class every week (stage 166, ADR 2260).
      "repeat.may",
      // How many are left on the pack that paid for the last one, for the message.
      "repeat.left",
      "duplicate.check",
      "waitlist.position",
      // Asked about a place, and what staff do by hand on a waitlist (stage 165).
      "waitlist.answer",
      "waitlist.offer",
      "waitlist.moveUp",
      "me.family",
      "person.link.list",
      "order.get",
      "extensionSettings.list",
      "notification.send",
      "agreement.listHealthNotes",
      // On the day (stage 173): what a class takes with who gives it, whether it has too few
      // people, what a coach is told beside a name, and who has stopped coming.
      "capacity.kept",
      "state.ahead",
      "person.listMarks",
      "visit.stopped",
      "care.listMarks",
      "person.careOnList",
      "person.may",
      // What a class or a room asks of an adult with a child, and who can come (stage 167).
      "ages.adults",
      "staffing.free",
      "staffing.week",
      // Who is away while people are booked with them (stage 174): only for who may read it.
      "staffing.awayList",
      // One to ones (stage 152): what a client holds that could pay, before they book; and, on the
      // set-up screen, who gives a service and whether they have open hours.
      "allowance.options",
      // Make-ups (stage 182): what saying they can't come gives, whose are still to use, and the
      // business's days for one staff add.
      "allowance.makeUp",
      // A free first class (stage 187), taken at the public-write door.
      "intake.firstOpen",
      "intake.firstBook",
      "allowance.list",
      "settings.timezone",
      "staffing.qualify",
      "staffing.qualifications",
      "staffing.hours.list",
      // A wall screen's classes: the booking system's timetable file (stage 83 step 5).
      "outside.classes",
      // A special day (stage 145): whether that date has hours of its own.
      "openingHours.day.get",
      // Which location a class is at, on staff's screens (stage 168).
      "location.list",
      // What a one to one costs, and whether it is given, at the location asked about.
      "location.values.at",
      // A coach's page (stage 186): the names of the certificates they chose to show, and whether
      // the business has these pages at all.
      "staffing.certificates.shown",
      "extensionSettings.mine",
      // What to bring, for one person, and the numbers the business's own words state (stage 179).
      "bring.options",
      "wording.numbers",
      // What a class type or a one to one needs first (stage 157): what can be asked for, on its
      // settings, and whether somebody has it, before they press Book and on a class's list.
      "needs.choices",
      "needs.check",
      // Rooms booked by time (stage 158): when one is free, what is in it, and what a booking passes.
      "rooms.free",
      "rooms.passes",
      "rooms.week",
      "rooms.check",
      // What a late cancel or a no-show costs, the free ones and the misses so far, and letting
      // someone off, a person's own act (stage 164, ADRs 2240 and 2242).
      "misses.preview",
      "misses.terms",
      "misses.mine",
      "misses.letOff",
      // The currency those amounts are in.
      "order.settings.get",
    ],
    modules: ["ops", "routine-mail", "email-send", "storage"],
  },
  objects: {
    // A kind of class (stage 78, ADR 0980): what a series and its classes are of, how it shows,
    // and its booking rules when they differ from the organisation's (Settings → Extensions →
    // Bookings; empty: the organisation's). It was Programs' object, with these rules added onto
    // it by Bookings; it is Bookings' own so that Bookings installs without Programs. Programs,
    // a domain pack, relates its class programs to it.
    classtype: {
      label: "Class type",
      plural: "Class types",
      icon: "users",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New class type", fields: ["name", "colour"] },
      description:
        "A kind of class (Strength, Yoga, Kids): what a series and its classes are of, with its " +
        "booking rules when they differ from the organisation's.",
      navigation: "settings",
      place: { key: "bookings" },
      // Anyone reads the name, order and stream of a class type they can book (stage 102, ADR
      // 1350; the owner, 2026-12-22): the public timetable shows the stream a class is in. One
      // booked by staff only is not theirs to read; a member staff booked in reads it through
      // their booking. Its rules are read through the class by the host.
      // One kept off the website (stage 154, ADR 2140) is still a signed-in member's to read.
      public: {
        read: ["name", "order", "stream", "labels", "online", ...WHO_READS],
        when: [
          { field: "staffOnly", is: false },
          { field: "offWebsite", is: false, visitorsOnly: true },
        ],
      },
      customerVia: {
        from: "bookings.booking",
        field: "classType",
        read: ["name", "order", "stream", "labels", "online", ...WHO_READS],
      },
      ages: AGES_ADULT,
      bring: BRING,
      needs: NEEDS,
      fields: {
        name: { type: "text", label: "Name", required: true },
        order: { type: "number", label: "Order" },
        // The stream it is in (stage 102, ADR 1350): one at most. A stream deleted leaves its
        // classes on, in no stream.
        stream: { type: "relation", label: "Stream", to: "bookings.stream" },
        // Stage 154: the gym's own words on it, whether it is joined online, and the website.
        labels: labelsField(
          "Your own words for it (Beginner, Low impact): {term:customers} filter by them.",
        ),
        online: {
          type: "select",
          label: "Where",
          options: ONLINE,
          description: "Whether its classes are joined online too, or only. Empty: here.",
        },
        onlineLink: {
          type: "url",
          format: "web",
          label: "Online link",
          description:
            "The link its classes are joined with. Only {term:customers} booked into a class are " +
            "given it, shortly before the class starts.",
          // What members are sent to: a person's to change, as the address of every email's link is.
          personApproves: true,
        },
        offWebsite: {
          type: "boolean",
          label: "Hide from the website",
          description:
            "Visitors to the website do not see its classes. Signed-in {term:customers} still do.",
          personApproves: true,
        },
        colour: {
          type: "text",
          label: "Colour",
          description: "How its classes show on the timetable, e.g. #2f6fed.",
        },
        opensDays: {
          type: "number",
          label: "Booking opens (days before)",
          description:
            "{Term:customers} may book this many days before a class. Empty: the organisation's setting.",
          min: 0,
          max: 365,
          step: 0.5,
          personApproves: true,
          byLocation: true,
        },
        opensMinute: {
          type: "number",
          label: "Booking opens at",
          format: "timeOfDay",
          description:
            "The time of day booking opens, in minutes after local midnight (480 is 8:00 am). " +
            "Empty: the organisation's setting; empty there too, the time the class starts.",
          min: 0,
          max: 1_439,
          step: 1,
          personApproves: true,
          byLocation: true,
        },
        closesMinutes: minutes(
          "Booking closes (minutes before)",
          "{Term:customers} may book until this many minutes before a class starts (0: until it starts). " +
            "Empty: the organisation's setting.",
        ),
        lateMinutes: minutes(
          "Late cancel from (minutes before)",
          "A cancel this close to the start or closer is late and keeps the class it used. Empty: " +
            "the organisation's setting.",
        ),
        ...classTypeCancelFields,
        promotionMinutes: minutes(
          "Waitlist stops (minutes before)",
          "Nobody is moved in from the waitlist after this: a place freed later goes to whoever " +
            "books first. Empty: the organisation's setting.",
        ),
        ...waitlistTypeFields,
        // What happens on the day of its classes (stage 173).
        ...classTypeDayFields,
        reminderMinutes: {
          ...minutes(
            "Reminder (minutes before)",
            "When {term:customers} booked into a class are emailed a reminder, at most two days before. " +
              "Empty: the organisation's setting.",
          ),
          // At most two days: the reminder's minute scan reads the classes this far ahead (ADR 0570).
          max: 2_880,
        },
        dropInPrice: {
          type: "number",
          label: "Drop-in price",
          description:
            "What one class costs someone paying for it on the website, in the organisation's " +
            "currency. Empty: the organisation's setting; empty there too, no drop-ins.",
          min: 0,
          max: 100_000,
          step: 0.01,
          personApproves: true,
          byLocation: true,
        },
        // What someone on a plan pays (stage 183, ADR 2430); which plans is `planPrices` below.
        memberPrice: {
          ...memberPriceField().memberPrice,
          description:
            "What one class costs someone on a plan that doesn't cover it. 0 is free for them. " +
            "Empty: the same price.",
          personApproves: true,
          byLocation: true,
        },
        staffOnly: {
          type: "boolean",
          label: "Booked by staff only",
          description: "{Term:customers} cannot book its classes themselves; staff book them in.",
          personApproves: true,
          byLocation: true,
        },
        // Stage 157, ADR 2172: nobody books it themselves, and anyone may ask for a place.
        askFirst: {
          type: "boolean",
          label: "Ask first",
          description:
            "{Term:customers} ask for a place in its classes, and staff say yes or no on Today.",
          personApproves: true,
        },
        ...MAKE_UP_FIELDS,
        ...FREE_CLASS_FIELDS,
        // Who may book its classes, by age on the day of the class (stage 144, ADR 2041).
        ...ageFields(),
        // An adult with a child, and the gym's own words to tick (stage 167, ADRs 2270 and 2272).
        ...adultFields(),
        // Said on the class, never booked: somebody watching takes no place.
        watchers: {
          type: "boolean",
          label: "People can come to watch",
          description: "Said on the class. Someone watching takes no place and is not booked.",
        },
        watchersNote: {
          type: "text",
          label: "What it says about watching",
          description: "One adult can watch from the side. Empty: that people can come to watch.",
        },
        // What to bring, and what is good to know (stage 179, ADR 2390).
        ...bringFields(),
        // A level or a skill they need first (stage 157, ADR 2170).
        ...needsField(),
        // Preparation and pack-down (stage 45 decision 19, ADR 0627): minutes added to the coach's
        // pay hours for each class of this type. Pay only: they never make two classes clash.
        rosterBeforeMinutes: {
          type: "number",
          label: "Set-up minutes (pay)",
          description:
            "Minutes before each class counted in its {term:staffmember}'s pay hours (set-up). Empty: none. " +
            "They never stop a {term:staffmember} taking the class before.",
          min: 0,
          max: 240,
          step: 1,
          personApproves: true,
        },
        rosterAfterMinutes: {
          type: "number",
          label: "Pack-down minutes (pay)",
          description:
            "Minutes after each class counted in its {term:staffmember}'s pay hours (pack-down). Empty: none. " +
            "They never stop a {term:staffmember} taking the class after.",
          min: 0,
          max: 240,
          step: 1,
          personApproves: true,
        },
      },
    },
    // A stream (stage 102, ADR 1350): a group of classes ("Strength", "Mobility") with the colour
    // and icon its classes show in. Staff set classes up inside one; members see its name with a
    // class. Optional: a class in no stream shows plain.
    stream: {
      label: "Stream",
      plural: "Streams",
      icon: "layers",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New stream", fields: ["name", "colour", "icon"] },
      description:
        "A group of classes (Strength, Mobility, Gymnastics): its name, and the colour and icon " +
        "its classes show in on the timetable. A class type is in one stream at most.",
      navigation: "settings",
      place: { key: "bookings" },
      fields: {
        name: { type: "text", label: "Name", required: true },
        colour: { type: "select", label: "Colour", options: STREAM_COLOUR_OPTIONS },
        icon: { type: "select", label: "Icon", options: STREAM_ICON_OPTIONS },
        order: { type: "number", label: "Order", min: 0, step: 1, internal: true },
      },
      unique: [{ fields: ["name"] }],
      // Anyone reads a stream's name and look: it is shown with a class on the timetable.
      public: { read: ["name", "colour", "icon"] },
    },
    // A label (stage 154): the business's own word for a class or a kind of class ("Beginner",
    // "Low impact", "Women only"), that members filter the timetable by. None to start with.
    label: {
      label: "Label",
      plural: "Labels",
      icon: "tag",
      titleField: "name",
      byHand: { label: "New label", fields: ["name"] },
      description:
        "Your own word for a class (Beginner, Low impact, Silent). {Term:customers} see it on the " +
        "class and filter the timetable by it.",
      navigation: "settings",
      place: { key: "bookings" },
      fields: { name: { type: "text", label: "Name", required: true } },
      unique: [{ fields: ["name"] }],
      public: { read: ["name"] },
    },
    room: {
      label: "Room",
      plural: "Rooms",
      icon: "door-open",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New room", fields: ["name", "location", "places", "exclusive", "hours"] },
      description: "Where classes are held, and what {term:customers} book for themselves.",
      navigation: "settings",
      place: { key: "bookings" },
      fields: {
        name: { type: "text", label: "Name", required: true },
        location: { ...LOCATION, description: "The location it is at." },
        places: {
          type: "number",
          label: "Places",
          description: "The most the room holds: a guide for staff, not a limit on a class.",
          min: 0,
          step: 1,
        },
        // A private room (stage 49, ADR 0765): one class at a time in it, refused by the host for
        // every writer. Off for a shared floor many classes use at once.
        exclusive: {
          type: "boolean",
          label: "One booking at a time",
          description:
            "Nothing else can be booked in this room while a class is in it. Turning it on is " +
            "refused while two classes still to come overlap in it.",
          default: false,
        },
        // When it is open (stage 145, ADR 2051): the host answers from this and the business's
        // hours. Hours of its own are set on Settings, Opening hours. Empty reads as the first.
        hours: {
          type: "select",
          label: "Open",
          description:
            "When people can use the room. Set hours of its own on Settings, Opening hours.",
          options: [
            { value: "business", label: "Same as the {term:business}" },
            { value: "staffed", label: "Only when staffed" },
            { value: "own", label: "Its own hours" },
          ],
        },
        // Booked by {term:customers} themselves (stage 158): its rules, off until turned on.
        ...roomBookingFields,
        notes: { type: "longText", label: "Notes" },
        // Gear and good to know (stage 179): for every class and one to one held in it.
        ...bringFields(),
      },
      bring: BRING,
      keepsHours: { field: "hours" },
      // Part of how a location is set up: one made from another gets its own (ADR 2284).
      located: { field: "location", copied: true },
      ages: AGES_ADULT,
      needs: NEEDS,
      public: { read: ROOM_READ },
    },
    // A thing people need (stage 179, ADR 2390): grip socks, a towel. Asked for by the class types,
    // one to ones and rooms that list it; the host asks, prices and refuses (the SDK's `gear`).
    gear: {
      label: "Gear",
      plural: "Gear",
      icon: "shirt",
      titleField: "name",
      description:
        "A thing people need for a class, a one to one or a room (grip socks, a towel): whether " +
        "they must have it, and whether they can borrow or buy it.",
      // Set up on the House rules and gear screen alone, as the rules below are.
      navigation: "none",
      gear: GEAR,
      fields: {
        name: { type: "text", label: "Name", required: true },
        ...gearFields(),
      },
      unique: [{ fields: ["name"] }],
    },
    // A house rule (stage 179): one line, with a sentence more when it needs one. Shown everywhere,
    // or only for one room or one class type. None to start with.
    houserule: {
      houseRules: true,
      label: "House rule",
      plural: "House rules",
      icon: "list-checks",
      titleField: "rule",
      description:
        "One line people keep to (Re-rack your weights), everywhere, in one room or on one class " +
        "type. {Term:customers} read them in Account and on the class.",
      navigation: "none",
      fields: {
        rule: { type: "text", label: "Rule", required: true },
        more: {
          type: "text",
          label: "A sentence more",
          description: "Why, or how. Empty: the rule says enough.",
        },
        room: {
          type: "relation",
          label: "Only in this room",
          to: "bookings.room",
          description: "Empty, with no class type: it shows everywhere.",
        },
        classType: {
          type: "relation",
          label: "Only on this class type",
          to: "bookings.classtype",
        },
        order: { type: "number", label: "Order", min: 0, step: 1, internal: true },
      },
      // The rules are the business's own public words, as its opening hours are.
      public: { read: ["rule", "more", "room", "classType", "order"] },
    },
    ...roomObjects,
    staffmember: {
      // Was `coach` (stage 78 step 3, ADR 1130): renamed in place where a host holds it.
      renamedFrom: "coach",
      label: "{Term:staffmember}",
      plural: "{Term:staffmembers}",
      icon: "user-round",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New {term:staffmember}", fields: ["name", "user"] },
      description: "Who teaches classes. Name, photo and bio are shown on the timetable.",
      navigation: "settings",
      place: { key: "bookings" },
      fields: {
        name: { type: "text", label: "Name", required: true },
        photo: { type: "url", label: "Photo" },
        bio: {
          type: "longText",
          label: "Short bio",
          description: "What their page says about them, in their own words.",
        },
        // Theirs, written on their own screen and not read by anybody outside yet (stage 186).
        bioWaiting: {
          type: "longText",
          label: "Words waiting to be checked",
          description:
            "What they wrote for their page. {Term:customers} read it once it is checked.",
        },
        user: {
          type: "user",
          label: "Staff account",
          description:
            "Their staff account, if they have one (a visiting {term:staffmember} may not).",
        },
        active: { type: "boolean", label: "Active", default: true },
        videoLink: {
          type: "url",
          format: "web",
          label: "Their video link",
          description:
            "Where they meet someone for a one to one by video. Only the person booked sees it, " +
            "from 15 minutes before. " +
            "Empty: the one to one's own link.",
        },
        // Works for themselves here (stage 174, ADR 2345): what they owe the business is a plan.
        paysDirect: {
          type: "boolean",
          label: "Clients pay them directly",
          description:
            "Their one to ones are booked here and paid straight to them: the {term:business} " +
            "takes nothing for them. Rent they pay you is a plan they are on.",
          default: false,
          personApproves: true,
        },
      },
      // One coach profile per staff account (stage 45, ADR 0621): the host writes the right
      // profile when a shift changes hands, and an account's classes are its profile's.
      unique: [{ fields: ["user"] }],
      // Whether they still work here is read too, so that nobody who has left has a page.
      public: { read: ["name", "photo", "bio", "active", "paysDirect"] },
      // Whoever has a one to one with them, still working here or not (stage 152).
      customerVia: {
        from: "bookings.appointment",
        field: "staffMember",
        read: ["name", "photo", "bio", "paysDirect"],
      },
    },
    series: {
      label: "Series",
      plural: "Series",
      icon: "calendar-sync",
      titleField: "title",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: {
        label: "New weekly class",
        help: "Makes the class on these days every week, eight weeks ahead.",
        // One row per time, each with its own days: a class at 6 am and 6 pm is two rows, and
        // makes two weekly classes (the owner, 2026-12-17).
        times: { weekdays: "weekdays", time: "time", length: "length" },
        fields: [
          "classType",
          "weekdays",
          "time",
          "length",
          "firstDate",
          "location",
          "room",
          "staffMember",
          "places",
        ],
      },
      titleDefault: { from: ["classType"] },
      description:
        "One line of the timetable: a class type on chosen weekdays at a local time, from a " +
        "date. The host makes its classes ahead.",
      place: { key: "bookings", order: 31 },
      fields: {
        title: { type: "text", label: "Title" },
        classType: {
          type: "relation",
          label: "Class type",
          to: "bookings.classtype",
          required: true,
        },
        weekdays: { type: "multiSelect", label: "Weekdays", options: WEEKDAYS, required: true },
        time: {
          type: "text",
          label: "Starts at (local time)",
          description: "In the series' time zone.",
          format: "timeOfDay",
          required: true,
        },
        length: {
          type: "number",
          label: "Length (minutes)",
          required: true,
          min: 5,
          max: 1440,
          step: 1,
        },
        location: LOCATION,
        room: { type: "relation", label: "Room", to: "bookings.room" },
        // Who coaches is a person's to change (stage 45 step 4, ADR 0626): the assistant, an MCP
        // client or code may ask, and a person applies it. It changes someone's working week.
        staffMember: {
          type: "relation",
          label: "{Term:staffmember}",
          to: "bookings.staffmember",
          renamedFrom: "coach",
          personApproves: true,
        },
        places: { type: "number", label: "Places", required: true, min: 0, step: 1 },
        firstDate: { type: "date", label: "First date", required: true },
        lastDate: { type: "date", label: "Last date", description: "Empty: ongoing." },
        timezone: { type: "timezone", label: "Time zone" },
        state: {
          type: "select",
          label: "State",
          track: "timeline",
          options: [
            { value: "active", label: "Active" },
            { value: "ended", label: "Ended" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "active",
        moves: [{ from: "active", to: "ended", by: ["staff"], final: true }],
      },
      located: { field: "location" },
      agree: [{ a: "location", b: "room.location" }],
      recurring: {
        generates: "class",
        link: "series",
        rule: {
          weekdays: "weekdays",
          time: "time",
          length: "length",
          from: "firstDate",
          until: "lastDate",
          zone: "timezone",
        },
        into: { starts: "startsAt", ends: "endsAt", zone: "timezone", changed: "changed" },
        copy: {
          title: "title",
          classType: "classType",
          location: "location",
          room: "room",
          staffMember: "staffMember",
          // Who takes it every week, kept beside who takes this one: a stand-in is seen by the two
          // being different (stage 154).
          usualStaffMember: "staffMember",
          places: "places",
        },
        // Who else gives it every week (stage 173).
        also: { object: "classcoach", on: "class", every: "everyWeek" },
        cancel: "cancelled",
        ended: { field: "state", in: ["ended"] },
        closures: {
          object: "closure",
          from: "fromDate",
          until: "untilDate",
          at: "locations",
          // What members read of why, never the closure's own name, which staff write for staff.
          copy: { membersReason: "membersReason" },
        },
        // The organisation's "opens" setting is at most 56 days; a class 56 days out must exist
        // when its booking opens, so one day more (as horizonAtLeast adds for a class type's).
        horizonDays: 58,
        // Never less than the longest window a class type opens booking (ADR 0500, 0505).
        horizonAtLeast: { object: "classtype", field: "opensDays" },
      },
      // A signed-in member reads an active weekly class's identity alone (the owner, 2026-12-22,
      // ADR 0402 amended): never its coach, places, times or room. A field another pack adds to it
      // for members (Programs' session number) joins it with `readWith`.
      signedIn: { read: [], when: { field: "state", in: ["active"] } },
      indexes: [["state"], ["classType"]],
    },
    // A booked time a coach works (the scheduled archetype, ADR 1140): its title, times, zone,
    // class type and calendar, its coach's shift and its room. It keeps its own states.
    class: adopt(CLASS_SCHEDULED, {
      label: "Class",
      plural: "Classes",
      icon: "calendar-clock",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: {
        label: "Add a one-off class",
        help: "A class outside the weekly timetable. Classes every week come from a weekly class.",
        fields: ["classType", "startsAt", "endsAt", "location", "room", "staffMember", "places"],
      },
      titleDefault: { from: ["classType"] },
      description:
        "One dated class: made by a series, or a one-off. {Term:customers} book its places; its record " +
        "page is its list.",
      place: { key: "bookings", order: 30 },
      fields: {
        series: {
          type: "relation",
          label: "Series",
          to: "bookings.series",
          readOnly: true,
          description: "The series that made it. Empty for a one-off class.",
        },
        location: LOCATION,
        room: { type: "relation", label: "Room", to: "bookings.room" },
        // A person's to change (ADR 0626), as the series' coach: an AI's swap waits for a person.
        staffMember: {
          type: "relation",
          label: "{Term:staffmember}",
          to: "bookings.staffmember",
          renamedFrom: "coach",
          personApproves: true,
        },
        usualStaffMember: {
          type: "relation",
          label: "Usual {term:staffmember}",
          to: "bookings.staffmember",
          readOnly: true,
          description:
            "Who takes it every week, from its series. When somebody else takes this one, the " +
            "timetable shows them as standing in.",
        },
        // Required: a class is never unlimited by leaving its places empty.
        places: { type: "number", label: "Places", required: true, min: 0, step: 1 },
        notes: { type: "longText", label: "Notes for {term:customers}" },
        wetPlace: {
          type: "text",
          label: "If it's wet",
          description: "Where it moves in wet weather, for a class held outside.",
        },
        labels: labelsField("Labels of this one class, beside its class type's."),
        online: {
          type: "select",
          label: "Where",
          options: ONLINE,
          description: "Empty: as its class type.",
        },
        onlineLink: {
          type: "url",
          format: "web",
          label: "Online link",
          description:
            "This class's own link. Empty: its class type's. Only {term:customers} booked into " +
            "it are given it, shortly before it starts.",
          personApproves: true,
        },
        state: {
          type: "select",
          label: "State",
          track: "timeline",
          options: [
            { value: "scheduled", label: "Scheduled" },
            { value: "cancelled", label: "Cancelled" },
            { value: "done", label: "Done" },
          ],
        },
        changed: {
          type: "boolean",
          label: "Changed from its series",
          readOnly: true,
          description:
            "Moved, or its state changed, by hand: its series no longer changes it. A field " +
            "changed by hand alone (another {term:staffmember} that day) stays this class's own, and later " +
            "changes to its series still reach the rest.",
        },
        cancelledReason: {
          type: "longText",
          label: "Why it was cancelled",
          readOnly: true,
          description:
            "The reason staff gave when they cancelled the class, for staff alone: {term:customers} " +
            "read the one above.",
        },
        membersReason: {
          type: "text",
          label: "What {term:customers} read about the cancel",
          description:
            "Shown on the timetable and in the email when the class is cancelled: Mia is away today.",
        },
        // A class that is not scheduled cannot be booked by a member (the booking's create rule).
        keepOn: {
          type: "boolean",
          label: "On whoever comes",
          description:
            "Staff said to run it though few are booked: it is never called off for that.",
          personApproves: true,
        },
        closed: {
          type: "formula",
          label: "Closed to {term:customers}",
          expression: 'coalesce(state, "scheduled") != "scheduled"',
        },
      },
      states: {
        field: "state",
        initial: "scheduled",
        moves: [
          // The host cancels a class (a closure, a series ended, each confirmed by a person, ADR
          // 0500), and so does cancelClass: a person's act, or an AI's request a person approves
          // (ADR 0552). No other staff write cancels one. Its bookings follow in the same batch.
          // Only until the class ends (binding the tool's staff write; the host is not bound): a
          // class that happened is not cancelled afterwards, so no-shows never sit on one.
          {
            from: "scheduled",
            to: "cancelled",
            by: ["host"],
            tools: ["cancelClass"],
            window: { until: "endsAt" },
            bindsStaff: true,
            final: true,
          },
          { from: "scheduled", to: "done", by: ["staff", "host"], final: true },
        ],
        // Fewer people than it needs, so long before it starts (stage 173, ADR 2332).
        after: [callOff],
      },
      located: { field: "location" },
      agree: [{ a: "location", b: "room.location" }],
      // Members see how many places are left (decision 13), never who has them but those who chose
      // to be on class lists (`going`, stage 156, ADR 2160): the number, the
      // number only when three or fewer are left, or neither, as the business chose (ADR 2140).
      capacity: {
        places: "places",
        show: "exact",
        showSetting: "placesLeft",
        lowAt: 3,
        // Until it ends: who was at a class is nobody's to read afterwards.
        going: {
          setting: "whosGoing",
          until: "endsAt",
          when: { field: "state", in: ["scheduled"] },
        },
        // So many for each coach on it, and places kept for staff (stage 173, ADR 2333).
        keeps: classKeeps,
      },
      // A class is a shift its coach works (stage 45, ADR 0621): the host refuses one staff
      // account on two overlapping shifts (two classes, a class and a duty), for every writer, and
      // answers a write with its warnings (the coach away or not qualified, a class with no
      // coach). A coach profile with no account (a visiting coach) covers the class for members
      // and claims nobody's time. A class done still counts (pay reads it); a cancelled one not.
      staffed: {
        who: { account: "user" },
        live: ["scheduled", "done"],
        place: "room.name",
        pattern: { link: "series", who: "staffMember" },
        // Pay only (ADR 0627): the class type's set-up and pack-down minutes, and the evidence a
        // class was run: its bookings, ticked by whoever took the list.
        payBefore: { field: "classType.rosterBeforeMinutes" },
        payAfter: { field: "classType.rosterAfterMinutes" },
        evidence: { object: "booking", link: "class", by: "markedBy" },
      },
      // A class takes its room while it is on, when the room takes one booking at a time or
      // customers book it (stage 49, ADR 0765; stage 158): the host refuses a second class (or, later, an appointment) in it at an
      // overlapping time, for every writer. A shared room is never claimed. The room calendar
      // shows it by its title (stage 57, ADR 0844).
      occupies: {
        live: ["scheduled", "done"],
        only: ["exclusive", "bookable"],
        title: "title",
      },
      // A cancelled one stays, so that somebody looking for it reads that it is off (stage 154).
      // Visitors see none of a class type kept off the website, and none at all when the timetable
      // is for members (ADR 2140).
      public: {
        read: CLASS_READ,
        when: [
          { field: "state", in: ["scheduled", "cancelled"] },
          { via: "classType", field: "offWebsite", is: false, visitorsOnly: true },
          { setting: "timetableFor", in: ["everyone"], visitorsOnly: true },
        ],
      },
      // A booking's member reads their class whatever its state (a cancelled one says so), and
      // the weekly class that made it (`series`, the owner, 2026-12-22, ADR 0402 amended): which
      // of its program's sessions the class runs is read on it.
      customerVia: {
        from: "bookings.booking",
        field: "class",
        read: [...CLASS_READ, "series"],
      },
      indexes: [
        ["startsAt"],
        ["state", "startsAt"],
        ["series"],
        ["classType", "startsAt"],
        ["endsAt"],
        ["location", "startsAt"],
      ],
      order: [
        "title",
        "series",
        "classType",
        "startsAt",
        "endsAt",
        "timezone",
        "location",
        "room",
        "wetPlace",
        "staffMember",
        "usualStaffMember",
        "places",
        "online",
        "onlineLink",
        "labels",
        "notes",
        "state",
        "changed",
        "membersReason",
        "cancelledReason",
        "keepOn",
        "closed",
      ],
    }),
    classcoach: classCoach,
    stopped: stoppedObject,
    closure: {
      label: "Closure",
      plural: "Closures",
      icon: "calendar-x",
      titleField: "name",
      // What its records are about in time: its list's calendar (ADR 1051).
      calendar: { date: "fromDate", end: "untilDate" },
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: {
        label: "New closure",
        help: "Days the {term:business} is shut: no class is held or booked on them.",
        fields: ["name", "fromDate", "untilDate", "locations", "membersReason"],
      },
      description:
        "Dates the {term:business} is closed (holidays): no classes are made on them, and classes already " +
        "made are cancelled (a person confirms when any have bookings).",
      navigation: "settings",
      place: { key: "bookings" },
      fields: {
        name: { type: "text", label: "Reason", required: true },
        fromDate: { type: "date", label: "From", required: true },
        untilDate: { type: "date", label: "Until", required: true },
        // Where it shuts (stage 168, ADR 2285). Empty: everywhere.
        locations: {
          type: "relation",
          label: "Locations",
          to: "location",
          many: true,
          description: "Only these are closed. Empty: every location.",
        },
        membersReason: {
          type: "text",
          label: "What {term:customers} read",
          description:
            "Shown on the classes it cancels, on the timetable and in the email: Closed for the " +
            "long weekend. The reason above is for staff.",
        },
      },
    },
    booking: {
      label: "Booking",
      plural: "Bookings",
      icon: "calendar-check",
      titleField: "title",
      titleDefault: { from: ["person"] },
      description: "One person's place in one class.",
      place: { key: "bookings", order: 32 },
      // Live (stage 74, ADR 1030): a change to a class's bookings tells whoever reads that class's
      // bookings (the front desk's day, a class's list) that it changed, never what.
      live: ["class"],
      fields: {
        title: { type: "text", label: "Title" },
        class: { type: "relation", label: "Class", to: "bookings.class", required: true },
        // Set on every booking but a guest's drop-in held while unpaid, which is nobody's until the
        // payment is verified (`sellable.moves.guest`: the host keeps it set in every other state).
        person: { type: "relation", label: "Person", to: "person" },
        state: { type: "select", label: "State", track: "timeline", options: BOOKING_STATES },
        // What they said about each thing the class needs, and what it comes to (stage 179).
        ...gearChoiceFields(),
        // Joined online (stage 154, ADR 2142): it takes no place in the room. Chosen when it is
        // made, and only for a class that is here or online.
        online: {
          type: "boolean",
          label: "Joins online",
          description: "They join by the class's online link, and take no place in the room.",
        },
        // The holder's id, shown by the membership's or pass's name (U14).
        holder: {
          type: "text",
          label: "Paid from",
          format: "record",
          refersTo: ["memberships.membership", "memberships.pass", "bookings.makeup"],
          description:
            "The membership, pass or make-up class the booking spent a use of (its id). Left empty, " +
            "the host chooses the one whose use would lapse first.",
        },
        // Read-only does a second thing: routine mail's tie to the run's record ignores a read-only
        // relation (ADRs 0590 and 0980), so two bookings sharing only a class type never tie. The
        // tie that matters is `class` (the place-free mail goes about another booking of the same
        // class); marking `class` read-only would silently refuse that mail
        // (apps/runner/test/routine-mail.test.ts).
        classType: {
          type: "relation",
          label: "Class type",
          to: "bookings.classtype",
          readOnly: true,
          description: "The class's type, copied by the host: what a membership's limits read.",
        },
        location: {
          type: "relation",
          label: "Location",
          to: "location",
          readOnly: true,
          description: "Where the class is, copied by the host: what a plan's locations read.",
        },
        weekday: {
          type: "number",
          label: "Weekday",
          format: "weekday",
          readOnly: true,
          description: "The class's local weekday (1 Monday to 7 Sunday), set by the host.",
        },
        minute: {
          type: "number",
          label: "Local start time",
          format: "timeOfDay",
          readOnly: true,
          description: "The class's local start, in minutes after midnight, set by the host.",
        },
        paidOtherwise: {
          type: "boolean",
          label: "Paid another way",
          readOnly: true,
          description:
            "Paid at the desk (a walk-in staff booked) or as a drop-in on the website: it " +
            "spends no use. Set when it is made.",
        },
        free: {
          type: "boolean",
          label: "Free first class",
          readOnly: true,
          description:
            "Booked free by someone who had never been (stage 187). Set by the host when it is made.",
        },
        freeGiven: {
          type: "text",
          label: "Free first class: who asked",
          readOnly: true,
          internal: true,
          description:
            "The details it was booked with, as codes nobody can read: the same details get no " +
            "second one. Set by the host when it is made.",
        },
        // A drop-in (ADR 0560): what it cost and its order, written by the host at the buy.
        dropInPrice: {
          type: "number",
          label: "Drop-in paid",
          readOnly: true,
          description: "What the drop-in cost, set by the host when it was bought.",
        },
        dropInOrder: {
          type: "text",
          label: "Drop-in order",
          format: "order",
          readOnly: true,
          description: "The order that pays for this drop-in, set by the host.",
        },
        bookedBy: {
          type: "user",
          label: "Booked by",
          readOnly: true,
          description: "The staff account that booked it. Empty when the {term:customer} booked.",
        },
        madeBy: {
          type: "relation",
          label: "Booked by ({term:customer})",
          to: "person",
          readOnly: true,
          description:
            "The {term:customer} who made it, set by the host: the person themselves, or the parent or " +
            "guardian who booked for them. Empty when staff booked. Nobody edits it.",
        },
        movedFrom: {
          type: "relation",
          label: "Moved from",
          to: "bookings.booking",
          readOnly: true,
          description: "The booking this one replaced when it was moved to this class.",
        },
        repeat: {
          type: "relation",
          label: "Booked every week by",
          to: "bookings.repeat",
          readOnly: true,
          description: "The weekly booking that made this one. Empty when it was booked by hand.",
        },
        note: { type: "longText", label: "Staff note" },
        // Who does what in the room, for this class only (stage 173, ADR 2334): a lane, a station.
        group: {
          type: "text",
          label: "Group",
          description: "The group or lane staff put them in, for this class only.",
        },
        // Who comes with the child it is for (stage 167, ADR 2270): named as it is made, and theirs
        // or staff's to change after.
        ...adultWithFields(),
        ...adultGearField(),
        withChild: {
          type: "boolean",
          label: "There with a child",
          readOnly: true,
          description:
            "The place of an adult who comes with a child, made with the child's by the host.",
        },
        guestOf: {
          type: "relation",
          label: "Guest of",
          to: "person",
          readOnly: true,
          description:
            "The {term:customer} who brings them, set by the host. Empty for everybody else.",
        },
        // "Book anyway" (stage 144, ADR 2041): what staff let them past, written by the desk's tools.
        ...anywayFields(),
        // Who ticked the name (or marked a no-show), and when (step 7): the coach who was first.
        markedAt: {
          type: "datetime",
          label: "Attendance marked",
          readOnly: true,
          description: "When a {term:staffmember} ticked them as come, or marked them as not come.",
        },
        markedBy: {
          type: "user",
          label: "Marked by",
          readOnly: true,
          description: "The staff account that marked their attendance.",
        },
        markedByName: {
          type: "text",
          label: "Marked by",
          snapshotOf: "markedBy",
          readOnly: true,
          description: "That staff member's name as it was then.",
        },
        // The waitlist's record of what the host did (ADR 0520), for the class list and messages.
        promotedAt: {
          type: "datetime",
          label: "Moved in from the waitlist",
          readOnly: true,
          description: "When the host moved them in from the waitlist.",
        },
        passedOverAt: {
          type: "datetime",
          label: "Passed over",
          readOnly: true,
          description:
            "When a place was free but nothing they hold could pay for it: they stay waiting.",
        },
        passedOverReason: {
          type: "text",
          label: "Why passed over",
          format: "reason",
          readOnly: true,
          description:
            "The host's reason (no_uses_left, ended, not_live, not_covered, on_hold…), shown in words.",
        },
        // Asked about a place, told of one, and moved to the front (stage 165, ADRs 2250 to 2253).
        ...waitlistBookingFields,
        // What cancelling late or not turning up came to (stage 164, ADR 2240), kept by the host.
        ...cancelRuleFields(),
      },
      located: { path: "class.location" },
      states: {
        field: "state",
        initial: "booked",
        create: {
          // A member or staff join a full class's waitlist (ADR 0520: only while it is full,
          // before the cut-off). Held while paying (step 8) is the host's alone.
          in: { waiting: ["staff", "customer", "host"], pending: ["host"] },
          window: { from: opens, until: closes },
          // A class type booked by staff only (staff may book it).
          staffOnly: NOT_THEIRS_TO_BOOK,
          // A class that is not scheduled (cancelled or done): nobody books it, staff included.
          closed: "class.closed",
        },
        // A class the gym cancels (cancelClass, a closure, a series changed, ended or trashed)
        // cancels every booking that holds a place or a use in the same batch: booked, ticked,
        // marked not come and cancelled late included, each use given back once (ADRs 0507, 0553).
        follows: {
          relation: "class",
          when: { cancelled: "cancelled_by_us" },
          from: FOLLOW_CANCEL,
        },
        // A member asks to cancel; the host picks in time or late by its clock (ADR 0503).
        // "change" answers until when they may move it to another time (stage 166).
        requests: { cancel: ["cancelled", "late_cancelled"], change: ["moved"] },
        moves: [
          { from: "pending", to: "booked", by: ["host"] },
          { from: "pending", to: "expired", by: ["host"], final: true },
          // The host promotes (taking the waitlist's hold); a member waiting on a class with a
          // free place (after the cut-off, say) takes it themselves, inside the booking window
          // and the staff-only rule, never a place held for the queue (ADR 0520).
          {
            from: "waiting",
            to: "booked",
            by: ["host", "customer"],
            window: { from: opens, until: closes },
            staffOnly: NOT_THEIRS_TO_BOOK,
          },
          { from: "waiting", to: "left", by: ["staff", "customer"], final: true },
          {
            from: "booked",
            to: "cancelled",
            by: ["staff", "customer"],
            final: true,
            window: { until: bookingLateFrom },
            // In time for everyone, staff included (ADR 0507): giving a use back later is a
            // person's own act, the move below.
            bindsStaff: true,
          },
          // Not final: a class the gym cancels afterwards gives the kept use back (ADR 0553).
          {
            from: "booked",
            to: "late_cancelled",
            by: ["staff", "customer"],
            window: { from: bookingLateFrom, until: "class.startsAt" },
          },
          // A person on the staff gives the use back whatever the time, with a reason, through
          // returnUse alone (ADR 0513's `tools`: humanOnly, with its permission).
          { from: "booked", to: "excused", by: ["host"], tools: ["returnUse"], final: true },
          // A coach ticks a name from an hour before the class, and any time after it (a late
          // correction), never days ahead (a window that binds staff, ADR 0551). Unticked, it is
          // booked again; a no-show ticked is attended. Each keeps the use.
          {
            from: "booked",
            to: "attended",
            // The host, when they check in at the door (stage 169, ADR 2293).
            by: ["staff", "host"],
            window: { from: listOpens },
            bindsStaff: true,
          },
          { from: "attended", to: "booked", by: ["staff"] },
          // Marked by a coach once the class has started; by the host after it (states.after).
          {
            from: "booked",
            to: "no_show",
            by: ["staff", "host"],
            window: { from: "class.startsAt" },
            bindsStaff: true,
          },
          { from: "no_show", to: "attended", by: ["staff"] },
          // One that costs nothing, or that staff let them off: the class comes back (ADR 2242).
          { from: "late_cancelled", to: "excused", by: ["host"], final: true },
          { from: "no_show", to: "no_show_excused", by: ["host"], final: true },
          // Not come by the business's time before the start: the place goes to someone else
          // (stage 173, ADR 2331). Staff let them back in while there is a place.
          { from: "booked", to: GIVEN_AWAY, by: ["host"] },
          { from: "booked", to: NO_SHOW_GIVEN, by: ["host"] },
          { from: NO_SHOW_GIVEN, to: GIVEN_AWAY, by: ["host"] },
          {
            from: [GIVEN_AWAY, NO_SHOW_GIVEN],
            to: "booked",
            by: ["staff"],
            window: { from: listOpens, until: "class.endsAt" },
            bindsStaff: true,
          },
          { from: FOLLOW_CANCEL, to: "cancelled_by_us", by: ["host"], final: true },
          // A suspension takes it (stage 180, ADR 2401): the place is free, the use stays spent. Taken
          // back, it is cancelled as the business's by the move above.
          { from: "booked", to: "lost", by: ["host"] },
          // A move to another class: made only by making the new booking (`movedFrom`), in its
          // batch (ADR 0551), and only before the class starts; after it, giving the use back is a
          // person's act (returnUse). A member's own change is free until their cancel would be
          // late, and not made after it (stage 166, ADR 2262).
          {
            from: "booked",
            to: "moved",
            by: ["staff", "customer"],
            final: true,
            window: { until: "class.startsAt" },
            bindsStaff: true,
            customerWindow: { until: bookingLateFrom },
            customerIf: "changeAllowed",
          },
        ],
        // 30 minutes after a class ends, a booking still booked is a no-show, only when someone
        // on the class was marked (its list was taken): a forgotten list makes nobody a no-show
        // (spec 31, decision 11; ADR 0550).
        after: [
          {
            from: "booked",
            to: "no_show",
            at: "class.endsAt",
            minutesAfter: 30,
            ifAnyIn: ["attended", "no_show"],
          },
          ...giveAwayMoves,
        ],
      },
      // A class's bookings are the list its coach reads (stage 44, ADR 0643): the host may mark a
      // health note beside each Person on it, asked for by the class's id only.
      healthNotes: {
        list: "class",
        person: "person",
        // Whoever its list shows with a face: never somebody who cancelled or moved off it.
        states: ["booked", "attended", "no_show", "no_show_excused", ...GONE_STATES],
      },
      // Someone who came to a class has been here (stage 170, ADR 2300).
      // Their free first class doesn't count: an offer for new people is still theirs after it.
      joined: { person: "person", states: ["attended"], unless: "free" },
      // Someone who has never been may book one free, once (stage 187, ADR 2470).
      freeFirst: FREE_CLASS_SPEC,
      // The class type's ages (stage 144, ADR 2041): how old they are on the day of the class.
      agesOf: {
        person: "person",
        of: "class.classType",
        on: "class.startsAt",
        zone: "class.timezone",
        enter: ["booked", "waiting"],
        anyway: "anywayRules",
        // The adult with a child (stage 167, ADRs 2270 and 2271): where they need a place, theirs is
        // made with the child's, paid the same way, and given back with the last child's.
        adult: {
          with: "adult",
          name: "adultName",
          states: ACTIVE,
          waits: "waiting",
          same: "class",
          as: "withChild",
          copies: ["online", "paidOtherwise", "dropInPrice", "dropInOrder", "bookedBy"],
          release: "cancel",
          gear: "adultGear",
        },
        tick: "ticked",
      },
      // Before a booking (stage 44, ADRs 0641 and 0644): checked when a caller makes one booked
      // or waiting, or a waiter takes a free place, for the booking's Person; a drop-in at its
      // order. The host's own moves (promotion, a paid drop-in) are not.
      agreements: {
        point: "booking",
        label: "Before a booking",
        suggests: ["waiver", "health", "guardian"],
        enter: ["booked", "waiting"],
        person: "person",
        // The timetable and drop-in blocks show what is due and let a person agree (step 5).
        inlineStep: true,
      },
      // Someone on hold, or outside what they can book, is refused by the host before a booking of
      // theirs is made, waited for or moved in from the waitlist (stage 146, ADR 2060). Hours are
      // the class's own.
      personRules: {
        person: "person",
        enter: ["pending", "waiting", "booked"],
        at: "class.startsAt",
        zone: "class.timezone",
        what: ["class.classType"],
        cancel: "cancelled_by_us",
        lose: "lost",
        again: [
          "person",
          "class",
          "online",
          "paidOtherwise",
          "madeBy",
          "note",
          "gear",
          ...WITH,
          "withChild",
        ],
        anyway: "anywayRules",
        // Ticked in, they came: a visit (stage 169, ADR 2290). The check-in tablet ticks them.
        came: { state: "attended", ends: "class.endsAt", at: "markedAt", closes: checkInCloses },
      },
      // Somebody a member brings has a place of their own, made with the member's (stage 181).
      guests: { place: "own", mark: "guestOf" },
      // A place on the class while held, booked, attended or a no-show (ADR 0501).
      // Its waitlist (ADR 0520): a place given back before the class type's "waitlist stops"
      // time (else the organisation's) goes to the first waiter, whom the host moves in.
      claims: {
        on: "class",
        held: ["pending"],
        confirmed: ["booked", "attended", "no_show", "no_show_excused"],
        // Somebody joining online takes no place, where the class is here or online (ADR 2142).
        // An online-only class has places as any other, so it is not one of these.
        unless: { field: "online", allowed: { first: ONLINE_MODE, in: ["also"] } },
        waitlist: waitlistSpec(lateFrom),
      },
      unique: [{ fields: ["person", "class"], states: ACTIVE }],
      // The online link (stage 154, ADR 2141): whoever is booked into a class that is online too,
      // or only, is given it from the business's minutes before the start until the end. No other
      // read answers it.
      gives: {
        onlineLink: {
          value: ONLINE_LINK,
          live: ["booked", "attended"],
          when: { first: ONLINE_MODE, in: ["also", "only"] },
          opens: { at: "class.startsAt", minutesBefore: { setting: "onlineOpensMinutes" } },
          closes: "class.endsAt",
        },
      },
      // How much one person books (stage 153, ADR 2131), each limit its own setting and off until
      // it is set: places on a waitlist and drop-ins being paid for count. Staff are not bound.
      limits: {
        person: "person",
        states: ACTIVE,
        starts: "class.startsAt",
        ends: "class.endsAt",
        zone: "class.timezone",
        atOnce: "mostAtOnce",
        inDay: "mostInDay",
        inRow: "inRowMinutes",
        overlap: "overlapAllowed",
      },
      // A drop-in (decision 8, ADR 0560): x.bookings.buy has the host make the booking held
      // (`pending`, a place claimed) with its order, priced from the class type's drop-in price,
      // else the organisation's. A verified payment books it; the order expiring or cancelled
      // releases it (`expired`). A paid one cancelled in time, given back by a person, or
      // cancelled by the gym owes its money back, which a person with orders:refund approves
      // (decision 15). A late cancel and a no-show keep it (no fee, no refund).
      sellable: {
        price: "dropInPrice",
        memberPrice: { price: "class.classType.memberPrice", plans: "class.classType.memberPlans" },
        mayBeFree: "members",
        // A place joined online, or in a class that is only online, is not used here: it is paid
        // for on the website and never in the app (stage 171, ADR 2310).
        usedIn: {
          online: [
            { first: ["online"], in: [true] },
            { first: ONLINE_MODE, in: ["only"] },
          ],
        },
        // Stripe's "Fee for Personal Training/Fitness Classes" (in-person group classes); a human
        // admin may override it in Settings -> Orders.
        tax: { code: "txcd_50021003" },
        moves: {
          held: "pending",
          paid: "booked",
          expired: "expired",
          refund: ["cancelled", "excused", "no_show_excused", "cancelled_by_us", GIVEN_AWAY],
          price: { field: "class.classType.dropInPrice", setting: "dropInPrice" },
          title: "class.title",
          order: "dropInOrder",
          // A visitor is matched to no Person until they have paid (ADR 0560): their hold is
          // nobody's, blocks nobody's own booking and says nothing about who has the address.
          guest: true,
          // How much of a class unpaid guest holds may take at once.
          holdCap: { setting: "dropInHoldPercent" },
          // Paid for in the app, held for as long as a room or a one to one is.
          hold: { setting: "payHoldMinutes" },
        },
        // In the finance reports (ADR 0792): earned when the class starts.
        finance: {
          category: { key: "drop_ins", label: "Drop-ins" },
          earned: "at_date",
          at: "class.startsAt",
        },
      },
      // A spender of the Memberships pack's holders (stage 32b's ids, spec 32): booked spends,
      // an in-time cancel, a class the gym cancels and a move give back; a late cancel and a
      // no-show keep it. The period is the class's, and its type and local time are what a
      // membership's limits read (ADRs 0493 and 0494).
      allowance: {
        spends: {
          person: "person",
          holder: "holder",
          spendIn: ["booked"],
          returnIn: [
            "cancelled",
            "excused",
            "no_show_excused",
            "cancelled_by_us",
            "moved",
            GIVEN_AWAY,
          ],
          at: "class.startsAt",
          copy: { classType: "class.classType", location: "class.location" },
          local: { weekday: "weekday", minute: "minute", zone: "class.timezone" },
          movedFrom: { field: "movedFrom", state: "moved" },
          paidBy: ["memberships.membership", "memberships.pass", "bookings.makeup"],
          waived: "paidOtherwise",
          // Coming starts the days of a pass that starts at the first visit (stage 182, ADR 2420).
          came: ["attended"],
          makeUp: MAKE_UP_SPEC,
          // A membership ended by its payer's cooling off (stage 44 step 7, ADR 0647): its
          // bookings for classes not yet started are cancelled as the gym's, their places freed
          // for the waitlist and their uses given back.
          released: "cancelled_by_us",
        },
      },
      // A class attended counts towards a challenge (stage 184, ADR 2440): once, whatever was booked.
      counted: {
        as: "class",
        when: { field: "state", in: ["attended"] },
        at: "class.startsAt",
        once: "class",
        kind: "classType",
        title: "classType.name",
      },
      // A member reads and changes only their own bookings, and a parent or guardian staff linked
      // to a child the child's too (ADR 0540); never anyone else's (decision 13).
      customer: {
        field: "person",
        read: [
          "person",
          "class",
          "state",
          "holder",
          "classType",
          "promotedAt",
          "passedOverAt",
          "passedOverReason",
          ...WAITLIST_READ,
          "paidOtherwise",
          "free",
          "dropInPrice",
          "dropInOrder",
          "repeat",
          "online",
          ...WITH,
          "withChild",
          "missOutcome",
          "missFee",
          "missCredit",
          "missWhy",
          "gear",
          "gearDue",
          "gearPaid",
        ],
        write: ["class", "state", "holder", "online", "gear", ...WITH],
        // Which class, which holder and whether online are chosen when it is made, never after
        // (ADR 0507).
        createOnly: ["class", "holder", "online", "ticked"],
        // A guardian books, cancels and joins waitlists for a live dependant, under the same
        // windows and rules, and reads their bookings (ADR 0540). The use is the child's: the
        // allowance spends the booking's Person's holders only.
        guardians: { write: true, madeBy: "madeBy" },
      },
      // In the member's own calendar (stage 62 step 2, ADR 0891): a booking that holds a place, and
      // one they came to, with the class type's name, the room and the class's times. A place on
      // the waitlist is not an event; a cancelled or moved booking drops out on the next fetch.
      calendarEntry: {
        starts: "class.startsAt",
        ends: "class.endsAt",
        title: "classType.name",
        place: "class.room.name",
        live: ["booked", "attended"],
        // In their own list (stage 142, ADR 2020): a place waited for, one not paid yet, what they
        // came to or missed, and what was cancelled, with the class's own zone and its coach. A
        // booking moved to another class shows as the new one; one left or never paid, as nothing.
        zone: "class.timezone",
        who: "class.staffMember.name",
        with: "adultName",
        withPerson: "adult",
        says: {
          waiting: "waiting",
          pending: "to_pay",
          attended: "came",
          no_show: "missed",
          no_show_excused: "missed",
          [GIVEN_AWAY]: "missed",
          [NO_SHOW_GIVEN]: "missed",
          cancelled: "cancelled",
          late_cancelled: "cancelled",
          excused: "cancelled",
          cancelled_by_us: "called_off",
          lost: "called_off",
        },
      },
      // Until when a cancel is free, what a late one and a no-show cost after it, and how many stop
      // someone booking ahead (stage 164, ADR 2240). The host settles each once.
      cancelRule: classCancelRule,
      timelineLinks: ["person"],
      // The gear (stage 179, ADR 2390): nobody books with a must-have not answered.
      bringOf: {
        person: "person",
        of: ["class.classType", "class.room"],
        at: "class.startsAt",
        until: "class.endsAt",
        ...GEAR_CHOICES,
        enter: ["booked", "pending"],
        // What was kept for them is free again (ADR 2454), a place given away included.
        leave: [
          "cancelled",
          "late_cancelled",
          "excused",
          "cancelled_by_us",
          "moved",
          "expired",
          "given_away",
        ],
        // Joined online, nothing is borrowed or bought at the desk.
        unless: "online",
      },
      indexes: [["class", "state"], ["person", "state"], ["state"]],
    },
    ...makeUpObjects,
    [PLACE_BELL]: placeBell,
    // The same class every week (stage 166, ADR 2260): someone wants a place at one weekday and
    // time, and the host books each week's as booking opens for them, before anyone else can.
    repeat: {
      label: "Weekly booking",
      plural: "Weekly bookings",
      icon: "repeat",
      titleField: "title",
      titleDefault: { from: ["classType"] },
      description:
        "A {term:customer}'s class every week at one day and time, which books itself as booking " +
        "opens for them.",
      place: { key: "bookings", order: 33 },
      fields: {
        title: { type: "text", label: "Title" },
        person: { type: "relation", label: "Person", to: "person", required: true },
        classType: {
          type: "relation",
          label: "Class type",
          to: "bookings.classtype",
          required: true,
        },
        weekday: {
          type: "number",
          label: "Weekday",
          format: "weekday",
          required: true,
          min: 1,
          max: 7,
          step: 1,
        },
        minute: {
          type: "number",
          label: "Starts at",
          format: "timeOfDay",
          description: "By the class's own clock, in minutes after midnight.",
          required: true,
          min: 0,
          max: 1_439,
          step: 1,
        },
        // The same class at the same time at another location is another one (stage 168).
        location: { ...LOCATION, description: "Where the class is." },
        from: { type: "date", label: "From", description: "Empty: from when it was set." },
        until: { type: "date", label: "Until", description: "Empty: until it is stopped." },
        waits: {
          type: "boolean",
          label: "Joins the waitlist when full",
          default: true,
        },
        // Asked once, when it is set, and kept for each week (stage 179, ADR 2390).
        gear: {
          ...gearChoiceFields().gear,
          description: "What they said about each thing they need, for every week it books.",
        },
        skips: {
          type: "longText",
          label: "Weeks skipped",
          description: "The dates left out (2027-02-09), separated by spaces.",
        },
        state: {
          type: "select",
          label: "State",
          track: "timeline",
          options: [
            { value: "active", label: "On" },
            { value: "asking", label: "Class has moved" },
            { value: "ended", label: "Stopped" },
          ],
        },
        // Who comes with the child each week, and what was ticked (stage 167): on every booking made.
        ...adultWithFields(),
        ...adultGearField(),
        setAt: {
          type: "datetime",
          label: "Set",
          readOnly: true,
          description: "When it was set: the host books them in this order.",
        },
        setBy: {
          type: "user",
          label: "Set by",
          readOnly: true,
          description: "The staff account that set it. Empty when the {term:customer} did.",
        },
        madeBy: {
          type: "relation",
          label: "Set by ({term:customer})",
          to: "person",
          readOnly: true,
          description: "The {term:customer} who set it: the person, or their parent or guardian.",
        },
        series: {
          type: "relation",
          label: "Weekly class",
          to: "bookings.series",
          readOnly: true,
          description: "The weekly class it was set on, by which the host sees that it moved.",
        },
        newWeekday: {
          type: "number",
          label: "Moved to weekday",
          format: "weekday",
          readOnly: true,
        },
        newMinute: {
          type: "number",
          label: "Moved to time",
          format: "timeOfDay",
          readOnly: true,
        },
        through: { type: "datetime", label: "Booked up to", readOnly: true },
        nextAt: { type: "datetime", label: "Looked at next", readOnly: true, internal: true },
        lastClass: {
          type: "relation",
          label: "Last class",
          to: "bookings.class",
          readOnly: true,
        },
        lastReason: {
          type: "text",
          label: "Why the last was not booked",
          format: "reason",
          readOnly: true,
        },
        lastAt: { type: "datetime", label: "Last looked at", readOnly: true },
      },
      states: {
        field: "state",
        initial: "active",
        moves: [
          // Its weekly class has no class at this time any more: they are asked before it follows.
          { from: "active", to: "asking", by: ["host"] },
          { from: ["active", "asking"], to: "ended", by: ["staff", "customer"], final: true },
        ],
      },
      repeats: {
        makes: "booking",
        link: "repeat",
        person: "person",
        madeBy: "madeBy",
        of: "classType",
        weekday: "weekday",
        minute: "minute",
        on: { starts: "startsAt", zone: "timezone", of: "classType", series: "series" },
        from: "from",
        until: "until",
        skips: "skips",
        waits: "waits",
        gear: "gear",
        setAt: "setAt",
        series: "series",
        suggests: { weekday: "newWeekday", minute: "newMinute" },
        state: "active",
        asks: "asking",
        through: "through",
        nextAt: "nextAt",
        last: { on: "lastClass", reason: "lastReason", at: "lastAt" },
        copies: WITH,
        kept: "repeatPlaces",
        allowed: { setting: "repeatAllowed", held: "repeats" },
      },
      located: { field: "location" },
      unique: [
        {
          fields: ["person", "classType", "weekday", "minute", "location"],
          states: ["active", "asking"],
        },
      ],
      // Their own, and a child's by the parent or guardian staff linked (ADR 0540).
      customer: {
        field: "person",
        read: [
          "person",
          "classType",
          "weekday",
          "minute",
          "location",
          "from",
          "until",
          "waits",
          "gear",
          "skips",
          "state",
          "setAt",
          "newWeekday",
          "newMinute",
          "lastClass",
          "lastReason",
          "lastAt",
          ...WITH,
        ],
        write: [
          "classType",
          "weekday",
          "minute",
          "location",
          "from",
          "until",
          "waits",
          "gear",
          "skips",
          "state",
          ...WITH,
        ],
        createOnly: ["classType", "weekday", "minute", "location", "from", "gear"],
        guardians: { write: true, madeBy: "madeBy" },
      },
      timelineLinks: ["person"],
      indexes: [["person", "state"], ["state"], ["classType", "state"]],
    },
    // A place asked for, in a class type that is asked for first (stage 157, ADR 2172).
    ask: askObject(asksClose),
    service: {
      label: "Service",
      plural: "Services",
      icon: "user-check",
      titleField: "title",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New service", fields: ["title", "length", "price"] },
      description:
        "A kind of one-to-one session the business offers (personal training, 60 minutes): its " +
        "length, buffers, the rooms it may use and its booking rules. Who gives it is a " +
        "qualification, not a list here. More lengths, each with its own price, are records of " +
        "their own (stage 152).",
      navigation: "settings",
      place: { key: "bookings" },
      ages: AGES,
      bring: BRING,
      needs: NEEDS,
      fields: {
        title: { type: "text", label: "Title", required: true },
        description: { type: "longText", label: "Description" },
        length: {
          type: "number",
          label: "Length (minutes)",
          required: true,
          min: 5,
          max: 480,
          step: 5,
        },
        // The buffer (stage 49, ADR 0760): minutes kept free in the coach's time and the room,
        // never part of the appointment's own times or its pay.
        bufferBefore: {
          type: "number",
          label: "Buffer before (minutes)",
          description:
            "Minutes kept free before each session, for the {term:staffmember} and the room.",
          min: 0,
          max: 240,
          step: 5,
        },
        bufferAfter: {
          type: "number",
          label: "Buffer after (minutes)",
          description:
            "Minutes kept free after each session, for the {term:staffmember} and the room.",
          min: 0,
          max: 240,
          step: 5,
        },
        price: {
          type: "currency",
          label: "Price per session",
          description:
            "What one session costs when paid for on its own. Empty: not sold per session.",
          personApproves: true,
          byLocation: true,
        },
        // What someone on a plan pays (stage 183, ADR 2430); which plans is `planPrices` below.
        memberPrice: {
          ...memberPriceField().memberPrice,
          min: 0.01,
          description: "What someone on a plan pays for one. Empty: the same price.",
          personApproves: true,
          byLocation: true,
        },
        // How many uses of a pass or a plan the first length spends (stage 152, ADR 2120).
        uses: usesOf("How many sessions of a pass or membership one booking uses. Empty: one."),
        photo: { type: "image", label: "Photo" },
        rooms: {
          type: "relation",
          label: "Rooms it may use",
          to: "bookings.room",
          many: true,
          description:
            "In the order they are offered: an appointment takes the first one free. Empty: it " +
            "needs no room.",
        },
        step: {
          type: "number",
          label: "Start times every (minutes)",
          description:
            "15, 30 or 60: start times on the hour and every this many minutes. Empty: 30.",
          min: 15,
          max: 60,
          step: 15,
        },
        opensDays: {
          type: "number",
          label: "Booking opens (days before)",
          description: "Clients may book this many days ahead. Empty: the organisation's setting.",
          min: 0,
          max: 365,
          step: 1,
          personApproves: true,
        },
        closesMinutes: minutes(
          "Booking closes (minutes before)",
          "Clients may book until this many minutes before a session. Empty: the organisation's " +
            "setting.",
        ),
        lateMinutes: minutes(
          "Late cancel from (minutes before)",
          "A cancel this close to the start or closer is late and keeps the session it used. " +
            "Empty: the organisation's setting.",
        ),
        // What a cancel costs in steps, a price for two and the rest (stage 174, ADR 2340).
        ...oneToOneRuleFields,
        // Who may book it, by age on the day (stage 144, ADR 2041).
        ...ageFields(),
        ...bringFields(),
        // A level or a skill they need first (stage 157, ADR 2170).
        ...needsField(),
        whoBooks: {
          type: "select",
          label: "Who books it",
          default: "members_visitors",
          options: [
            { value: "members_visitors", label: "{Term:customers} and visitors" },
            { value: "members", label: "{Term:customers} only" },
            { value: "staff", label: "Staff only" },
          ],
          personApproves: true,
        },
        active: { type: "boolean", label: "Offered", default: true },
        // Offered at some locations and not at others (stage 168, ADR 2280).
        notHere: {
          type: "boolean",
          label: "Not offered at a location",
          description: "Set for one location: nobody books it there, staff included.",
          byLocation: true,
          internal: true,
        },
        // Off until a person turns it on in One to ones (stage 152, ADR 2123): a service made
        // before members could book stays the staff's to book.
        bookable: {
          type: "select",
          label: "Booked in the app and on the website",
          description:
            "Whether {term:customers} book it themselves. Staff can always book it for them.",
          default: "desk",
          options: [
            { value: "desk", label: "No, staff book it" },
            { value: "online", label: "Yes" },
          ],
          personApproves: true,
        },
        payThere: {
          type: "boolean",
          label: "Can be paid for at the {term:business}",
          description:
            "Someone with nothing that covers it books it and pays its price when they come. Off: " +
            "only a pass or membership that covers it pays.",
          default: false,
          personApproves: true,
        },
        video: {
          type: "boolean",
          label: "By video",
          description: "It is held over a video call. The person booked is given the link.",
          default: false,
        },
        videoLink: {
          type: "url",
          format: "web",
          label: "Video link",
          description: "Used when the {term:staffmember} has no link of their own.",
        },
        // Booked by staff only: a customer cannot book it themselves (the create rule).
        staffOnly: {
          type: "formula",
          label: "Booked by staff only",
          expression:
            'coalesce(whoBooks, "members_visitors") = "staff" or coalesce(bookable, "desk") != "online"',
        },
        // Whether a customer may book it now and pay when they come (the allowance's `owed`, ADR
        // 2120). One for members only is paid for by what they hold.
        owable: {
          type: "formula",
          label: "Booked now, paid for later",
          expression:
            'coalesce(payThere, false) and coalesce(whoBooks, "members_visitors") = "members_visitors"',
        },
        // A service no longer offered: nobody books it, staff included (the create rule).
        closed: {
          type: "formula",
          label: "Not offered",
          expression: "not coalesce(active, true)",
        },
      },
      // What anyone sees before they book: only one a person has opened to the app and website.
      public: {
        read: SERVICE_READ,
        when: [
          { field: "bookable", in: ["online"] },
          { field: "active", is: true },
          { field: "whoBooks", in: ["members_visitors", "members"] },
        ],
      },
      // Someone booked reads what they booked, still offered or not. Never the video link: the
      // booking's `gives` answers it, shortly before (stage 174).
      customerVia: {
        from: "bookings.appointment",
        field: "service",
        read: SERVICE_READ,
      },
      indexes: [["active"]],
    },
    // Another length of a service (stage 152, ADR 2120), with its own price: a service lasts its
    // own `length` for its own `price`, and each of these is one more to choose.
    servicelength: {
      label: "Another length",
      plural: "More lengths",
      icon: "timer",
      titleField: "title",
      titleDefault: { from: ["service"] },
      description: "One more length a service can be booked for, with its own price.",
      // Set up on the One to ones screen, and on the service's own page.
      navigation: "none",
      fields: {
        title: { type: "text", label: "Title" },
        // What it is a length of never changes: an appointment's minutes and price are read by it.
        service: {
          type: "relation",
          label: "Service",
          to: "bookings.service",
          required: true,
        },
        minutes: {
          type: "number",
          label: "Length (minutes)",
          required: true,
          min: 5,
          max: 480,
          step: 5,
        },
        price: {
          type: "currency",
          label: "Price per session",
          description:
            "What one session of this length costs when paid for on its own. Empty: not sold on its own.",
          personApproves: true,
          byLocation: true,
        },
        // What someone on a plan pays (stage 183, ADR 2430); the service says which plans.
        memberPrice: {
          ...memberPriceField().memberPrice,
          min: 0.01,
          description: "What someone on a plan pays for one. Empty: the same price.",
          personApproves: true,
          byLocation: true,
        },
        uses: usesOf("How many sessions of a pass or membership this length uses. Empty: one."),
        pairPrice: PAIR_PRICE,
      },
      public: {
        read: ["title", "service", "minutes", "price", "memberPrice", "uses", "pairPrice"],
        when: { via: "service", field: "bookable", in: ["online"] },
      },
      customerVia: {
        from: "bookings.appointment",
        field: "lengthOption",
        read: ["title", "service", "minutes", "price", "uses", "pairPrice"],
      },
      indexes: [["service", "minutes"]],
    },
    // What one coach costs on top of a service's price ("$10 more", stage 152).
    serviceextra: {
      label: "Extra for a {term:staffmember}",
      plural: "Extras for {term:staffmembers}",
      icon: "circle-plus",
      titleField: "title",
      titleDefault: { from: ["staffMember", "service"] },
      description: "What a service costs on top of its price with one {term:staffmember}.",
      // Set up on the One to ones screen, and on the service's own page.
      navigation: "none",
      fields: {
        title: { type: "text", label: "Title" },
        service: {
          type: "relation",
          label: "Service",
          to: "bookings.service",
          required: true,
        },
        staffMember: {
          type: "relation",
          label: "{Term:staffmember}",
          to: "bookings.staffmember",
          required: true,
        },
        extra: {
          type: "currency",
          label: "On top of the price",
          required: true,
          personApproves: true,
        },
      },
      unique: [{ fields: ["service", "staffMember"] }],
      public: {
        read: ["service", "staffMember", "extra"],
        when: { via: "service", field: "bookable", in: ["online"] },
      },
    },
    // A booked time a coach works for a client (the scheduled archetype, ADR 1140): it keeps its
    // own states, every one mapped onto the archetype's three.
    appointment: adopt(APPOINTMENT_SCHEDULED, {
      label: "Appointment",
      plural: "Appointments",
      icon: "calendar-heart",
      titleDefault: { from: ["service", "person"] },
      // Booked by hand from its list (ADR 1052): the form calls bookAppointment, so the coach and
      // room must be free and it spends what the client holds, as the desk's booking does.
      byHand: {
        label: "Book an appointment",
        help: "One session with a {term:staffmember} for a client. It uses a session of a pass or membership they hold, unless they paid at the desk.",
        fields: ["person", "service", "startsAt", "staffMember", "room", "paidOtherwise", "note"],
        tool: {
          name: "bookAppointment",
          input: {
            person: "personId",
            service: "serviceId",
            startsAt: "startsAt",
            staffMember: "staffMemberId",
            room: "roomId",
            paidOtherwise: "paidAtDesk",
            note: "note",
          },
          made: "appointmentId",
        },
      },
      description:
        "One booked one-to-one session: a client, a {term:staffmember}, a service, a start and an end, and " +
        "the room it takes.",
      place: { key: "bookings", order: 33 },
      // Live (stage 74): a change to a coach's appointments tells whoever reads that coach's day.
      live: ["staffMember"],
      fields: {
        // Required when it is made (states.create.requires); not `required`, so erasing the client
        // keeps the appointment for pay and the business's books with the client cleared.
        person: { type: "relation", label: "Client", to: "person" },
        // Who gives it: a coach profile holding a staff account (account required, ADR 0760).
        // Empty only once a coach has left (uncovered): a manager gives it to another coach
        // (reassignAppointment, which an AI may only ask a person to do).
        staffMember: {
          type: "relation",
          label: "{Term:staffmember}",
          to: "bookings.staffmember",
          renamedFrom: "coach",
        },
        room: {
          type: "relation",
          label: "Room",
          to: "bookings.room",
          description: "Left empty, the host gives it the first of the service's rooms free then.",
        },
        // Its times, service and length change only by a move (a new appointment, ADR 0764).
        // Empty: the service's own length (stage 152, ADR 2120).
        lengthOption: {
          type: "relation",
          label: "Length",
          to: "bookings.servicelength",
          readOnly: true,
          description: "Which of the service's other lengths it is. Empty: the service's own.",
        },
        lateAnchor: {
          type: "datetime",
          label: "Late cancel counted from",
          readOnly: true,
          description:
            "Set by the host: its start, or, when it was moved, the start of the appointment it " +
            "replaced. The late-cancel point is counted back from it.",
        },
        state: {
          type: "select",
          label: "State",
          track: "timeline",
          options: APPOINTMENT_STATES,
        },
        // The holder's id, shown by the pass's or membership's name (U14).
        holder: {
          type: "text",
          label: "Paid from",
          format: "record",
          refersTo: ["memberships.pass", "memberships.membership", "bookings.freesession"],
          description:
            "The pass or membership the appointment spent a session of (its id). Left empty, the " +
            "host chooses the one whose session would lapse first.",
        },
        // What a pass's or a membership's services and limits read, filled by the host.
        location: LOCATION,
        // What a pass's or a membership's locations read, filled by the host.
        placeId: {
          type: "text",
          label: "Location (for passes)",
          readOnly: true,
          internal: true,
          description: "The location, copied by the host.",
        },
        serviceId: {
          type: "text",
          label: "Service (for passes)",
          readOnly: true,
          internal: true,
          description: "The service, copied by the host: what a pass's services are compared with.",
        },
        weekday: {
          type: "number",
          label: "Weekday",
          format: "weekday",
          readOnly: true,
          description: "The local weekday (1 Monday to 7 Sunday), set by the host.",
        },
        minute: {
          type: "number",
          label: "Local start time",
          format: "timeOfDay",
          readOnly: true,
          description: "The local start, in minutes after midnight, set by the host.",
        },
        paidOtherwise: {
          type: "boolean",
          label: "Paid at the desk",
          readOnly: true,
          description:
            "Paid at the desk or another way: it spends no session. Set when it is made.",
        },
        uses: {
          type: "number",
          label: "Sessions it uses",
          readOnly: true,
          description:
            "How many sessions of the pass or membership it uses, kept by the host when it is made.",
        },
        // Booked now and paid for when they come, where the service allows it (ADR 2120).
        owes: {
          type: "boolean",
          label: "Pays when they come",
          readOnly: true,
          description: "Booked without a pass or membership: they pay its price at the desk.",
        },
        amount: {
          type: "currency",
          label: "To pay",
          readOnly: true,
          description:
            "What it cost when it was booked, with any extra for the {term:staffmember}.",
        },
        paidAt: {
          type: "datetime",
          label: "Paid on",
          readOnly: true,
          description: "When it was paid, at the desk or by card in the app.",
        },
        paidOrder: {
          type: "text",
          label: "Order",
          format: "order",
          readOnly: true,
          description: "The order that pays for it, when it is paid by card in the app.",
        },
        bookedBy: {
          type: "user",
          label: "Booked by",
          readOnly: true,
          description: "The staff account that booked it.",
        },
        movedFrom: {
          type: "relation",
          label: "Moved from",
          to: "bookings.appointment",
          readOnly: true,
          description: "The appointment this one replaced when it was moved to another time.",
        },
        ...oneToOneExtraFields,
        // What cancelling it late came to (stage 174, ADR 2340), kept by the host.
        ...cancelRuleFields(),
        ...gearChoiceFields(),
        note: { type: "longText", label: "Staff note" },
        // "Book anyway" (stage 144, ADR 2041): what staff let them past, written by the desk's tools.
        ...anywayFields(),
        markedAt: {
          type: "datetime",
          label: "Attendance marked",
          readOnly: true,
          description: "When it was marked attended or not come.",
        },
        markedBy: {
          type: "user",
          label: "Marked by",
          readOnly: true,
          description: "The staff account that marked it. Empty when the host marked it attended.",
        },
        markedByName: {
          type: "text",
          label: "Marked by",
          snapshotOf: "markedBy",
          readOnly: true,
          description: "That staff member's name as it was then.",
        },
        cancelledReason: {
          type: "longText",
          label: "Why it was cancelled or given back",
          readOnly: true,
        },
        madeBy: {
          type: "relation",
          label: "Booked by ({term:customer})",
          to: "person",
          readOnly: true,
          description:
            "The {term:customer} who booked it, set by the host: the person themselves, or the " +
            "parent or guardian who booked for them. Empty when staff booked.",
        },
      },
      located: { field: "location" },
      agree: [{ a: "location", b: "room.location" }],
      states: {
        field: "state",
        initial: "booked",
        create: {
          // Held while paying (stage 49 step 8) and not paid yet (a standing series' date, step 9)
          // are the host's alone.
          in: { pending: ["host"], unpaid: ["host"] },
          window: { from: appointmentOpens, until: appointmentCloses },
          staffOnly: "service.staffOnly",
          // A service no longer offered: nobody books it, staff included.
          closed: ["service.closed", "service.notHere"],
          // Made for a client, by everyone, the host included.
          requires: ["person"],
          // One set for two people only names both (stage 174, ADR 2343).
          requiresOne: { when: "service.pairOnly", fields: ["secondPerson", "secondName"] },
        },
        // A cancel is in time or late by the host's clock, for every caller (ADR 0503).
        requests: { cancel: ["cancelled", "late_cancelled"], move: ["moved"] },
        moves: [
          { from: "pending", to: "booked", by: ["host"] },
          { from: "pending", to: "expired", by: ["host"], final: true },
          // Not paid yet: staff book it (a session spent, or paid at the desk).
          { from: "unpaid", to: "booked", by: ["staff"] },
          // In time, for everyone, staff included (ADR 0507): giving a session back later is a
          // person's own act (excuseAppointment), never a cancel's.
          {
            from: "booked",
            to: "cancelled",
            by: ["staff", "customer"],
            final: true,
            window: { until: oneToOneLateFrom },
            bindsStaff: true,
          },
          // Late: the session is used, with no fee (decision 1). Not final: a person may excuse it.
          {
            from: "booked",
            to: "late_cancelled",
            by: ["staff", "customer"],
            window: { from: oneToOneLateFrom, until: "startsAt" },
          },
          // A move to another time or coach: made only by making the new appointment
          // (`movedFrom`), in its batch (ADR 0551), before it starts; the session moves with it.
          {
            from: "booked",
            to: "moved",
            by: ["staff", "customer"],
            final: true,
            window: { until: "startsAt" },
            bindsStaff: true,
            // A client moves their own for free until a cancel would be late (ADR 2121), or for
            // as long as the service says (stage 174, ADR 2340).
            customerWindow: { until: oneToOneMoveUntil },
          },
          // Marked once it has started, by the coach or staff; attended by the host 30 minutes
          // after the end when nobody marked it (`after`). Each keeps the session.
          {
            from: "booked",
            to: "attended",
            by: ["staff", "host"],
            window: { from: "startsAt" },
            bindsStaff: true,
          },
          {
            from: "booked",
            to: "no_show",
            by: ["staff", "host"],
            window: { from: "startsAt" },
            bindsStaff: true,
          },
          // A correction, one into the other, within 7 days of the end.
          {
            from: "attended",
            to: "no_show",
            by: ["staff"],
            window: { until: correctable },
            bindsStaff: true,
          },
          {
            from: "no_show",
            to: "attended",
            by: ["staff"],
            window: { until: correctable },
            bindsStaff: true,
          },
          // A person on the staff gives the session back (decision 1), with a reason, through
          // excuseAppointment alone (ADR 0513).
          {
            from: ["late_cancelled", "no_show"],
            to: "excused",
            by: ["host"],
            tools: ["excuseAppointment"],
            final: true,
          },
          // Someone else is to take it, or nobody can (stage 174, ADR 2346): its client may say no
          // until it starts, whatever a cancel would cost, and has the session back.
          {
            from: "booked",
            to: "excused",
            by: ["customer"],
            staffOnly: "coverClosed",
            window: { until: "startsAt" },
            final: true,
          },
          // The business cancels it, the session given back: the host (a membership cooled off;
          // later a closure or a provider leaving), and a person through cancelAppointmentByUs.
          {
            from: ["pending", "unpaid", "booked"],
            to: "cancelled_by_us",
            by: ["host"],
            tools: ["cancelAppointmentByUs"],
            final: true,
          },
          // Taken by a suspension, the session kept; given back when staff take that back (ADR 2401).
          { from: "booked", to: "lost", by: ["host"] },
          { from: "lost", to: "cancelled_by_us", by: ["host"], final: true },
        ],
        // Nobody marked it: attended, 30 minutes after it ends (the spec's decision 9). The
        // session is kept either way, so this changes only reporting. Never one whose coach left
        // (no coach): nobody gave it.
        after: [
          {
            from: "booked",
            to: "attended",
            at: "endsAt",
            minutesAfter: 30,
            ifSet: ["staffMember"],
          },
        ],
      },
      // The coach's shift (stage 45, ADR 0621): one staff account is never on a class, a duty and
      // an appointment at once, the service's buffer included (ADR 0760), refused by the database
      // for every writer. A coach profile with no account cannot be booked (`account`). Its title
      // names the client, so the roster and the feed show it as its service (ADR 0761). Booked at
      // free times (ADRs 0762, 0763): the coach's open hours, the service's length, step and
      // rooms, the client's own appointments, the closures; staff are warned outside them.
      staffed: {
        who: { account: "user" },
        live: APPOINTMENT_LIVE,
        place: "room.name",
        claimBefore: { field: "service.bufferBefore" },
        claimAfter: { field: "service.bufferAfter" },
        account: "required",
        private: true,
        open: {
          length: {
            field: "service.length",
            choice: { by: "lengthOption", field: "minutes", of: "service" },
          },
          step: { field: "service.step" },
          rooms: { field: "service.rooms" },
          client: "person",
          closedBy: { object: "closure", from: "fromDate", until: "untilDate", at: "locations" },
          // The same time every week, kept for one client (stage 174, ADR 2341).
          held: {
            object: "weeklytime",
            who: "staffMember",
            client: "person",
            weekday: "weekday",
            minute: "minute",
            minutes: "minutes",
            zone: "timezone",
            from: "from",
            until: "until",
            live: ["active"],
            when: "holding",
          },
          customer: true,
        },
      },
      // Its room while it is on, when the room takes one booking at a time (ADR 0765), the
      // service's buffer kept free in it too. The room calendar shows the service, not the client.
      occupies: {
        live: APPOINTMENT_LIVE,
        before: { field: "service.bufferBefore" },
        after: { field: "service.bufferAfter" },
        only: ["exclusive", "bookable"],
      },
      cancelRule: oneToOneCancelRule,
      gives: oneToOneGives,
      // A spender of the Memberships pack's holders, as a class booking is: booked spends one
      // session of a pass or membership that covers the service; an in-time cancel, a move, an
      // excuse and the business's cancel give it back; a late cancel and a no-show keep it, with
      // no fee (decision 1). Staff may book it paid at the desk (`waived`, ADR 0506).
      allowance: {
        spends: {
          person: "person",
          holder: "holder",
          spendIn: ["booked"],
          returnIn: ["cancelled", "excused", "cancelled_by_us", "moved"],
          at: "startsAt",
          copy: { serviceId: "service.id", placeId: "location.id" },
          local: { weekday: "weekday", minute: "minute", zone: "timezone" },
          // Its times and service change only by a move, and a moved one keeps the late point of
          // the one it replaced (ADR 0764): a used session never comes back by a change of time.
          movedFrom: {
            field: "movedFrom",
            state: "moved",
            fixed: ["startsAt", "endsAt", "service", "lengthOption"],
            anchor: { field: "lateAnchor", from: "startsAt" },
          },
          paidBy: ["memberships.membership", "memberships.pass", "bookings.freesession"],
          waived: "paidOtherwise",
          came: ["attended"],
          // A longer one may use two (stage 152, ADR 2120), given back as they were taken.
          units: { field: "uses", from: ["lengthOption.uses", "service.uses"] },
          // Paid for when they come, only where the service allows it, or to a {term:staffmember}
          // whose clients pay them directly.
          owed: { field: "owes", when: ["service.owable", "staffMember.paysDirect"] },
          released: "cancelled_by_us",
        },
      },
      // Paid for by card in the app (stage 171, ADR 2310), as a room is (room-objects.ts). A late
      // cancel and a no-show keep the money, as they keep a session.
      sellable: {
        price: "amount",
        usedIn: { online: [{ first: ["service.video"], in: [true] }] },
        tax: { code: "txcd_50021003" },
        moves: {
          held: "pending",
          paid: "booked",
          expired: "expired",
          refund: ["cancelled", "excused", "cancelled_by_us"],
          tool: {
            price: true,
            sets: ["lengthOption", "location", "secondPerson", "secondName", "secondOwes"],
          },
          title: "service.title",
          order: "paidOrder",
          paidAt: "paidAt",
          hold: { setting: "payHoldMinutes" },
        },
        finance: {
          category: { key: "one_to_ones", label: "One to ones" },
          earned: "at_date",
          at: "startsAt",
        },
      },
      // The same question before a one-to-one session (stage 146, ADR 2060).
      personRules: {
        person: "person",
        enter: ["pending", "unpaid", "booked"],
        at: "startsAt",
        zone: "timezone",
        what: ["service"],
        cancel: "cancelled_by_us",
        lose: "lost",
        again: [
          "person",
          "service",
          "lengthOption",
          "staffMember",
          "room",
          "startsAt",
          "endsAt",
          "timezone",
          "paidOtherwise",
          "owes",
          "madeBy",
          "note",
          "gear",
        ],
        anyway: "anywayRules",
        // A visit too (stage 169, ADR 2290).
        came: { state: "attended", ends: "endsAt", at: "markedAt" },
      },
      joined: { person: "person", states: ["attended"] },
      // The service's ages (stage 144, ADR 2041), on the day of the appointment.
      agesOf: {
        person: "person",
        of: "service",
        on: "startsAt",
        zone: "timezone",
        enter: ["pending", "booked"],
        anyway: "anywayRules",
      },
      // Booked by its client (stage 49 step 6, stage 152): their own, and a parent or guardian
      // staff linked to a child the child's too (ADR 0540); never anyone else's. The host picks
      // the room; the price, what is owed and a move are the pack's tools' alone to set.
      customer: {
        field: "person",
        read: [
          "person",
          "service",
          "lengthOption",
          "staffMember",
          "location",
          "room",
          "startsAt",
          "endsAt",
          "timezone",
          "state",
          "holder",
          "uses",
          "paidOtherwise",
          "owes",
          "amount",
          "paidAt",
          "paidOrder",
          "secondPerson",
          "secondName",
          "secondOwes",
          "secondPaidAt",
          "direct",
          "weekly",
          "cover",
          "coverFor",
          "missOutcome",
          "missCredit",
          "gear",
          "gearDue",
          "gearPaid",
        ],
        write: ["service", "staffMember", "startsAt", "endsAt", "state", "holder", "gear"],
        createOnly: ["service", "staffMember", "startsAt", "endsAt", "holder"],
        guardians: { write: true, madeBy: "madeBy" },
      },
      bringOf: {
        person: "person",
        of: ["service", "room"],
        at: "startsAt",
        until: "endsAt",
        ...GEAR_CHOICES,
        enter: ["booked", "pending"],
        leave: ["cancelled", "late_cancelled", "excused", "cancelled_by_us", "moved", "expired"],
      },
      calendarEntry: {
        starts: "startsAt",
        ends: "endsAt",
        title: "service.title",
        place: "room.name",
        live: ["booked", "attended"],
        zone: "timezone",
        who: "staffMember.name",
        says: {
          pending: "to_pay",
          unpaid: "to_pay",
          attended: "came",
          no_show: "missed",
          cancelled: "cancelled",
          late_cancelled: "cancelled",
          excused: "cancelled",
          cancelled_by_us: "called_off",
          lost: "called_off",
        },
      },
      // Before an appointment (stage 44, ADRs 0641 and 0644): what the business attaches here is
      // due before the client's appointment is booked.
      agreements: {
        point: "appointment",
        label: "Before an appointment",
        suggests: ["waiver", "health", "guardian"],
        enter: ["booked"],
        person: "person",
        inlineStep: true,
      },
      timelineLinks: ["person"],
      indexes: [
        ["startsAt"],
        ["staffMember", "startsAt"],
        ["person", "startsAt"],
        ["state", "startsAt"],
        ["service"],
        ["endsAt"],
      ],
      order: [
        "title",
        "service",
        "lengthOption",
        "person",
        "staffMember",
        "location",
        "room",
        "startsAt",
        "endsAt",
        "timezone",
        "lateAnchor",
        "state",
        "holder",
        "serviceId",
        "placeId",
        "weekday",
        "minute",
        "uses",
        "paidOtherwise",
        "owes",
        "amount",
        "paidAt",
        "paidOrder",
        "secondPerson",
        "secondName",
        "secondOwes",
        "secondPaidAt",
        "direct",
        "weekly",
        "cover",
        "coverFor",
        "coverClosed",
        "bookedBy",
        "madeBy",
        "movedFrom",
        "missedAt",
        "missOutcome",
        "missFee",
        "missCredit",
        "missBack",
        "missFree",
        "missWhy",
        "letOffReason",
        "letOffAt",
        "letOffBy",
        "bookedStart",
        "gear",
        "gearDue",
        "gearPaid",
        "note",
        "anywayRules",
        "anywayReason",
        "markedAt",
        "markedBy",
        "markedByName",
        "cancelledReason",
      ],
    }),
    // The same time every week, a free one, who somebody's coach is and what they asked (stage 174).
    ...oneToOneObjects,
    ...reviewObject,
  },
  views: {
    todaysClasses: {
      label: "Today's classes",
      object: "bookings.class",
      filter: {
        and: [
          { field: "startsAt", op: "gte", value: { $relative: "today" } },
          { field: "startsAt", op: "lt", value: { $relative: "tomorrow" } },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      columns: [
        "title",
        "startsAt",
        "staffMember",
        "room",
        "places",
        "taken",
        "available",
        "state",
      ],
    },
    thisWeeksClasses: {
      label: "This week's classes",
      object: "bookings.class",
      filter: {
        and: [
          { field: "startsAt", op: "gte", value: { $relative: "startOfWeek" } },
          { field: "startsAt", op: "lt", value: { $relative: "startOfNextWeek" } },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      columns: ["title", "startsAt", "staffMember", "room", "taken", "available", "state"],
    },
    activeSeries: {
      label: "Timetable",
      object: "bookings.series",
      filter: { field: "state", op: "eq", value: "active" },
      sort: { field: "time", direction: "asc" },
      columns: [
        "title",
        "weekdays",
        "time",
        "length",
        "staffMember",
        "room",
        "places",
        "firstDate",
      ],
    },
    waitlists: {
      label: "Waiting",
      object: "bookings.booking",
      filter: { field: "state", op: "eq", value: "waiting" },
      sort: { field: "createdAt", direction: "asc" },
      columns: ["title", "class", "person", "createdAt", "askedAt", "answer", "passedOverReason"],
    },
    lateCancels: {
      label: "Late cancels",
      object: "bookings.booking",
      filter: { field: "state", op: "eq", value: "late_cancelled" },
      sort: { field: "updatedAt", direction: "desc" },
      columns: ["title", "class", "person", "updatedAt"],
    },
    // What the desk still has to take money for (stage 152): "Mark paid" is on each one's page.
    appointmentsToPay: {
      label: "To pay",
      object: "bookings.appointment",
      filter: {
        and: [
          { field: "owes", op: "eq", value: true },
          { field: "paidAt", op: "is_null" },
          { field: "state", op: "in", value: ["booked", "attended", "no_show", "late_cancelled"] },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      columns: ["title", "person", "staffMember", "startsAt", "amount", "state"],
    },
    // And for a room (stage 158).
    roomsToPay: {
      label: "Rooms to pay",
      object: "bookings.roombooking",
      filter: {
        and: [
          { field: "amount", op: "gt", value: 0 },
          { field: "paidAt", op: "is_null" },
          { field: "state", op: "in", value: ["booked", "attended"] },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      columns: ["title", "person", "room", "startsAt", "people", "amount"],
    },
    // Step 9's saved views: this month's, by when the booking last changed (became one).
    noShowsThisMonth: {
      label: "No-shows this month",
      object: "bookings.booking",
      filter: {
        and: [
          { field: "state", op: "in", value: ["no_show", NO_SHOW_GIVEN] },
          { field: "updatedAt", op: "gte", value: { $relative: "startOfMonth" } },
        ],
      },
      sort: { field: "updatedAt", direction: "desc" },
      columns: ["title", "class", "person", "markedByName", "updatedAt"],
    },
    lateCancelsThisMonth: {
      label: "Late cancels this month",
      object: "bookings.booking",
      filter: {
        and: [
          { field: "state", op: "eq", value: "late_cancelled" },
          { field: "updatedAt", op: "gte", value: { $relative: "startOfMonth" } },
        ],
      },
      sort: { field: "updatedAt", direction: "desc" },
      columns: ["title", "class", "person", "updatedAt"],
    },
  },
  recordTabs: {
    // A class's list: who is booked, on its record page.
    classBookings: {
      label: "Bookings",
      on: "bookings.class",
      tab: "bookings",
      view: {
        type: "table",
        object: "bookings.booking",
        relation: "class",
        columns: [
          "person",
          "state",
          "holder",
          "paidOtherwise",
          "dropInPrice",
          "bookedBy",
          "promotedAt",
          "passedOverReason",
          "markedAt",
          "markedByName",
          "createdAt",
        ],
        sort: { field: "createdAt", direction: "asc" },
      },
      order: 10,
    },
    seriesClasses: {
      label: "Classes",
      on: "bookings.series",
      tab: "classes",
      view: {
        type: "table",
        object: "bookings.class",
        relation: "series",
        columns: ["startsAt", "staffMember", "room", "places", "taken", "state", "changed"],
        sort: { field: "startsAt", direction: "asc" },
      },
      order: 10,
    },
    personBookings: {
      label: "Bookings",
      on: "person",
      tab: "bookings",
      view: {
        type: "table",
        object: "bookings.booking",
        relation: "person",
        columns: ["class", "state", "holder", "createdAt"],
        sort: { field: "createdAt", direction: "desc" },
      },
      order: 35,
    },
    // A client's appointments (stage 49), soonest last.
    personAppointments: {
      label: "Appointments",
      on: "person",
      tab: "bookings",
      view: {
        type: "table",
        object: "bookings.appointment",
        relation: "person",
        columns: ["service", "startsAt", "staffMember", "room", "state", "holder", "paidOtherwise"],
        sort: { field: "startsAt", direction: "desc" },
      },
      order: 36,
    },
    serviceAppointments: {
      label: "Appointments",
      on: "bookings.service",
      tab: "appointments",
      view: {
        type: "table",
        object: "bookings.appointment",
        relation: "service",
        columns: ["startsAt", "person", "staffMember", "room", "state"],
        sort: { field: "startsAt", direction: "desc" },
      },
      order: 10,
    },
  },
  // The members' email (ADR 0590): routine mail the host sends without a person's approval.
  routineMail: bookingsRoutineMail,
  // What a journey can start or stop on (stage 53, ADR 0802): the host records the last time each
  // person had each, in the write's batch. "Not seen for two weeks" is no `attended` for 14 days.
  // A tick taken back (attended to booked) is not a new booking. Attending is counted per day as
  // well (stage 82, ADR 1020), for the visit measures: a tick taken back, or a class the gym
  // cancels after it was ticked, takes it off.
  journeySignals: {
    booked: {
      label: "Class booked",
      description: "A place in a class is booked: made, taken from the waitlist, or paid for.",
      object: "booking",
      enters: ["booked"],
      from: ["pending", "waiting"],
    },
    attended: {
      label: "Class attended",
      description: "A {term:staffmember} ticks the person's name on a class's list.",
      object: "booking",
      enters: ["attended"],
      counted: true,
      leaves: ["booked", "cancelled_by_us"],
      // A visit is on its class's day, whenever the coach ticks it (or an import records it).
      day: "class.startsAt",
    },
    appointmentBooked: {
      label: "Appointment booked",
      description: "A one-to-one appointment is booked for the person.",
      object: "appointment",
      person: "person",
      enters: ["booked"],
    },
  },
  // What a business's rules are built from (stage 82, ADR 1020): "no visit in 14 days", "visits in
  // the last 2 weeks under half their usual". The host keeps what each reads; no SQL here.
  measures: {
    daysSinceVisit: {
      label: "Days since last visit",
      description:
        "Days since a {term:staffmember} last ticked them on a class; never, since they started.",
      shape: "daysSince",
      signal: "attended",
      baseline: "memberships.started",
      unit: { one: "visit", other: "visits" },
    },
    visits: {
      label: "Visits",
      description: "Classes they attended in the last days or weeks the rule says.",
      shape: "countIn",
      signal: "attended",
      unit: { one: "visit", other: "visits" },
    },
    usualVisits: {
      label: "Usual visits a week",
      description: "Their own average a week over the 8 weeks before; none with under 4 weeks.",
      shape: "usualRate",
      signal: "attended",
      unit: { one: "visit", other: "visits" },
    },
    daysSinceBooking: {
      label: "Days since last booking",
      shape: "daysSince",
      signal: "booked",
      unit: { one: "booking", other: "bookings" },
    },
    bookedAhead: {
      label: "Booked a class in the next days",
      description: "Whether they hold a place in a class starting within the days the rule says.",
      shape: "state",
      object: "booking",
      yes: ["booked"],
      within: { field: "class.startsAt" },
    },
  },
  // The organisation's booking rules, which a class type's own values override. Changed by a
  // person with the extensions permission (Settings → Extensions → Bookings).
  settingsPlace: "bookings",
  settings: {
    opensDays: {
      type: "number",
      label: "Booking opens (days before)",
      description:
        "{Term:customers} may book a class this many days before it. At most 56, the timetable's " +
        "horizon; a class type may open further ahead.",
      default: 7,
      says: { name: "booking window", as: "days", fields: ["classtype.opensDays"] },
      min: 0,
      max: 56,
      step: 0.5,
      personApproves: true,
      byLocation: true,
    },
    opensMinute: {
      type: "number",
      label: "Booking opens at (minutes after midnight)",
      description:
        "The time of day booking opens, by the class's own clock (480 is 8:00 am). Empty: the time " +
        "the class starts.",
      min: 0,
      max: 1_439,
      step: 1,
      personApproves: true,
      byLocation: true,
    },
    payPerClassOpensDays: {
      type: "number",
      label: "Paying per class: booking opens (days before)",
      description:
        "For {term:customers} with no membership or pass. Empty: the same as everyone. A plan or a pass " +
        "type has its own days, on itself.",
      min: 0,
      max: 56,
      step: 0.5,
      personApproves: true,
    },
    closesMinutes: {
      type: "number",
      label: "Booking closes (minutes before)",
      description:
        "{Term:customers} may book until this many minutes before a class (0: until it starts).",
      default: 0,
      min: 0,
      max: 10_080,
      personApproves: true,
      byLocation: true,
    },
    payPerClassClosesMinutes: {
      type: "number",
      label: "Paying per class: booking closes (minutes before)",
      description: "For {term:customers} with no membership or pass. Empty: the same as everyone.",
      min: 0,
      max: 10_080,
      personApproves: true,
    },
    // How much one person books (stage 153, ADR 2131). Empty: no limit.
    mostAtOnce: {
      type: "number",
      label: "Most classes booked at once",
      description:
        "A {term:customer} may hold this many classes not over yet, waitlists included. Empty: no limit.",
      min: 1,
      max: 100,
      step: 1,
      personApproves: true,
    },
    mostInDay: {
      type: "number",
      label: "Most classes in a day",
      description:
        "A {term:customer} may book this many classes on one day, waitlists included. Empty: no limit.",
      min: 1,
      max: 20,
      step: 1,
      personApproves: true,
    },
    inRowMinutes: {
      type: "number",
      label: "Two classes in a row: minutes between",
      description:
        "A {term:customer} may not book a class starting within this many minutes of another ending. " +
        "Empty: two in a row are allowed.",
      min: 1,
      max: 720,
      step: 1,
      personApproves: true,
    },
    // On by default so a business already running keeps what it had; a new one's setup turns it off.
    overlapAllowed: {
      type: "boolean",
      label: "Two classes at the same time",
      description: "Whether a {term:customer} may book two classes at the same time.",
      default: true,
      personApproves: true,
    },
    // The same class every week, and changing to another time (stage 166, ADRs 2260 and 2262).
    repeatAllowed: {
      type: "select",
      label: "{Term:customers} can repeat a class",
      description:
        "Whether a {term:customer} can have the same class booked for them every week. For chosen " +
        "plans: tick Repeat a class on the plan or pass type. Staff can always set one. Turning " +
        "it off stops new ones; those already set go on until they are stopped.",
      options: [
        { value: "everyone", label: "On" },
        { value: "plans", label: "For chosen plans" },
        { value: "nobody", label: "Off" },
      ],
      default: "everyone",
      personApproves: true,
    },
    changeAllowed: {
      type: "boolean",
      label: "{Term:customers} can change to another time",
      description:
        "Whether a {term:customer} can move a booking to another time of the same class, for free " +
        "until a cancel would be late.",
      default: true,
      personApproves: true,
    },
    repeatPlaces: {
      type: "number",
      label: "Places kept for repeats",
      description:
        "The most places in a class that weekly bookings can take before booking opens. Empty: all.",
      min: 1,
      max: 1_000,
      step: 1,
      personApproves: true,
    },
    lateMinutes: {
      type: "number",
      label: "Late cancel from (minutes before)",
      description: "A cancel this close to the start is late: it keeps the class it used.",
      default: 60,
      // Stated in the business's own words as {free cancel time} (stage 179, ADR 2392).
      says: { name: "free cancel time", as: "minutes", fields: ["classtype.lateMinutes"] },
      min: 0,
      max: 10_080,
      personApproves: true,
      byLocation: true,
    },
    ...makeUpSettings,
    ...freeClassSettings,
    ...cancelSettings,
    promotionMinutes: {
      type: "number",
      label: "Waitlist stops (minutes before)",
      description:
        "Nobody is moved in from the waitlist after this: a place freed later goes to whoever " +
        "books first.",
      default: 120,
      says: { name: "waitlist cut off", as: "minutes", fields: ["classtype.promotionMinutes"] },
      min: 0,
      max: 10_080,
      personApproves: true,
      byLocation: true,
    },
    // What the waitlist does with a place, and when (stage 165, ADR 2250).
    ...waitlistSettings,
    // The day of a class (stage 173).
    ...daySettings,
    dropInPrice: {
      type: "number",
      label: "Drop-in price",
      description:
        "What one class costs someone paying for it on the website, in the organisation's " +
        "currency, unless its class type sets its own. Empty: no drop-ins.",
      min: 0,
      max: 100_000,
      personApproves: true,
      byLocation: true,
    },
    payHoldMinutes: {
      type: "number",
      label: "Kept while they pay in the app (minutes)",
      description:
        "How long a place, a room or a one to one is kept for someone paying for it by card in " +
        "the app. Not paid by then, it is open to everyone again.",
      default: 10,
      min: 5,
      max: 60,
      personApproves: true,
    },
    dropInHoldPercent: {
      type: "number",
      label: "Places held for unpaid drop-ins (percent)",
      description:
        "At most this share of a class's places (at least one) may be held at once for visitors " +
        "who have not paid yet. More are told to try again shortly.",
      default: 50,
      min: 0,
      max: 100,
      personApproves: true,
    },
    reminderMinutes: {
      type: "number",
      label: "Reminder (minutes before)",
      description:
        "When {term:customers} booked into a class are emailed a reminder, unless its class type sets " +
        "its own: at most two days (2,880 minutes) before.",
      default: 180,
      min: 0,
      max: 2_880,
      personApproves: true,
      byLocation: true,
    },
    // Both reminders, a class's and a one to one's (stage 179, ADR 2391).
    remindWhatToBring: {
      type: "boolean",
      label: "Remind people what to bring",
      description:
        "Reminder emails list the gear someone still needs and what is good to know. Never what " +
        "they said they have.",
      default: true,
      personApproves: true,
    },
    // The timetable members read (stage 154). Each starts as the timetable always was.
    placesLeft: {
      type: "select",
      label: "Places left",
      description:
        "What {term:customers} are told of the places left in a class: how many, how many only " +
        "when 3 or fewer are left, or only whether it is full.",
      options: [
        { value: "exact", label: "Always" },
        { value: "low", label: "Only when nearly full" },
        { value: "availability", label: "Never" },
      ],
      default: "exact",
      personApproves: true,
    },
    whosGoing: {
      type: "boolean",
      label: "Who's going on a class",
      description:
        "A class shows the picture, first name and initial of {term:customers} who chose to be on " +
        "class lists, to people who can book it. Nobody is on one until they turn it on, and a child " +
        "never is.",
      default: true,
      personApproves: true,
    },
    timetableFor: {
      type: "select",
      label: "The timetable is for",
      description:
        "Everyone: visitors to the website read it. Otherwise only signed-in {term:customers} do.",
      options: [
        { value: "everyone", label: "Everyone" },
        { value: "members", label: "{Term:customers}" },
      ],
      default: "everyone",
      personApproves: true,
    },
    onlineOpensMinutes: {
      type: "number",
      label: "Online link opens (minutes before)",
      description:
        "Whoever is booked is given a class's online link this many minutes before it starts.",
      default: 15,
      min: 0,
      max: 1_440,
      personApproves: true,
    },
    tellCoachChange: {
      type: "boolean",
      label: "Tell people booked when the {term:staffmember} changes",
      description:
        "When somebody else takes a class, whoever is booked into it is told. The timetable shows " +
        "it either way.",
      default: false,
      personApproves: true,
    },
    // A page about each coach (stage 186, ADR 2462).
    coachPages: {
      type: "select",
      label: "{Term:staffmember} pages",
      description:
        "Each {term:staffmember} has a page {term:customers} open: their photo and words, the " +
        "certificates they chose to show, what they teach and a one to one with them.",
      options: [
        { value: "on", label: "On" },
        { value: "off", label: "Off" },
      ],
      default: "on",
      personApproves: true,
    },
    coachWords: {
      type: "select",
      label: "What a {term:staffmember} writes about themselves",
      description:
        "Shown on their page straight away, or once somebody at the {term:business} has checked it.",
      options: [
        { value: "straight", label: "Shows straight away" },
        { value: "checked", label: "Is checked first" },
      ],
      default: "straight",
      personApproves: true,
    },
    // Appointments' booking rules (stage 49), which a service's own values override.
    appointmentOpensDays: {
      type: "number",
      label: "Appointments: booking opens (days before)",
      description: "Clients may book a one-to-one session this many days ahead.",
      default: 28,
      min: 0,
      max: 365,
      personApproves: true,
      byLocation: true,
    },
    appointmentClosesMinutes: {
      type: "number",
      label: "Appointments: booking closes (minutes before)",
      description: "Clients may book a session until this many minutes before it (720: 12 hours).",
      default: 720,
      min: 0,
      max: 10_080,
      personApproves: true,
      byLocation: true,
    },
    appointmentLateMinutes: {
      type: "number",
      label: "Appointments: late cancel from (minutes before)",
      description:
        "A cancel this close to a session's start is late: the session is used, with no fee " +
        "(1,440: 24 hours). Staff can give it back.",
      default: 1_440,
      says: { name: "one to one cancel time", as: "minutes", fields: ["service.lateMinutes"] },
      min: 0,
      max: 10_080,
      personApproves: true,
      byLocation: true,
    },
    appointmentReminderMinutes: {
      type: "number",
      label: "Appointments: reminder (minutes before)",
      description:
        "When someone booked for a one to one is sent a reminder (1,440: 24 hours). At most two " +
        "days before.",
      default: 1_440,
      min: 0,
      max: 2_880,
      personApproves: true,
      byLocation: true,
    },
    bookingsUrl: {
      type: "text",
      label: "Where {term:customers} see their bookings",
      description:
        "The page on your site where a signed-in {term:customer} sees their bookings (https), linked from " +
        "every booking email, when it is on your site (Settings → Messages). Empty: the emails " +
        "say to sign in.",
      // The link every member email carries: a person's to change, as the booking rules are.
      personApproves: true,
    },
    // Feedback after a class (stage 29 step 5, decision 4; ADR 0723): which Forms form members
    // are asked to answer, and when. Who is asked and what they are sent is a person's choice.
    feedbackForm: {
      type: "text",
      label: "Feedback form (its address)",
      description:
        "The address of a Forms form answered by personal link (open, published, Who may answer: " +
        "By personal link) that {term:customers} are asked to " +
        "answer after a class they came to, with a link that works once and for a week; at most " +
        "once a month each, a child's to their parent or guardian. Empty: nobody is asked.",
      personApproves: true,
    },
    feedbackMinutes: {
      type: "number",
      label: "Feedback asked (minutes after the tick)",
      description: "How long after a {term:customer} is ticked as come the feedback email goes.",
      default: 180,
      min: 0,
      max: 2_880,
      personApproves: true,
    },
  },
  // The coach role (spec 31, decision 10; ADR 0436; stage 79 step 12, the owner's decisions of
  // 2026-11-30): the whole timetable and every class's list, booking someone in, finding anyone by
  // name with their basics, and ticking names on today's classes only. Nothing else: no money (no
  // holders' prices, desk payments or orders), no cancelling, moving or giving a use back (the
  // desk's grant), no settings. One role with Programs' and Rostering's coach (ADR 0990: the same
  // key): an admin sees one Coach, described by every part's sentence.
  roles: {
    staffmember: {
      label: "{Term:staffmember}",
      description:
        "Classes: sees the timetable and each class's list, books someone in, finds anyone by " +
        "name with what they hold and their bookings, and ticks who came on today's classes " +
        "(or marks who did not); no cancelling, moving or money.",
      permissions: ["bookings:staffmember"],
      read: ["bookings.class"],
      // Ticks are today's (spec 31): a change to a class or a booking only when the class starts
      // today in its own zone or is running now. Reading any day's classes and lists, and booking
      // someone in, are open (`only: "changes"`, stage 79).
      today: {
        "bookings.class": { at: "startsAt", until: "endsAt", zone: "timezone", only: "changes" },
        "bookings.booking": {
          at: "class.startsAt",
          until: "class.endsAt",
          zone: "class.timezone",
          only: "changes",
        },
        // Their one to ones (stage 152): marked done or not come on the day.
        "bookings.appointment": {
          at: "startsAt",
          until: "endsAt",
          zone: "timezone",
          only: "changes",
        },
      },
      // Members by name with the basics (stage 79): what they hold and their bookings, never a
      // price, a payment or the rest of their record.
      people: "basics",
    },
  },
  // The front desk's tools (ADR 0600): find people, book anyone (a walk-in too) into any class,
  // cancel for them, move them, give a use back, a class's full list and any day's classes. Any
  // member of staff holds them; an admin grants them to a coach, whose coach role they add to:
  // the coach's own list and ticks stay today's. Not cancelling a class (its own permission, and
  // a person's), not refunds (orders:refund), not people, orders, passes or memberships.
  // Appointments (stage 49, ADR 0764): `bookings:appointments` books, moves, cancels, marks and
  // reassigns one-to-one sessions, and reads any coach's day. Any member of staff holds it; an
  // admin grants it to a coach (a manager of the coaches).
  grantable: ["bookings:desk", "bookings:appointments"],
  grantableLabels: {
    "bookings:desk":
      "Front desk: find people; book, cancel and move classes and one-to-one sessions for " +
      "anyone; give a use back; mark sessions; see any day's classes and lists and every " +
      "{term:staffmember}'s day with its clients. For a {term:staffmember} who also works the desk.",
    "bookings:appointments":
      "Appointments: book one-to-one sessions for clients, move, cancel and mark them, give a " +
      "session back, give a session to another {term:staffmember}, and see any {term:staffmember}'s day. For a {term:staffmember} who " +
      "manages the others' sessions.",
  },
  tools: {
    timetable,
    classGet,
    streams,
    classAdd,
    classOnce,
    classMove,
    classTimes,
    closeGym,
    openGym,
    book,
    buy,
    cancel,
    leaveWaitlist,
    answerFreePlace,
    tellMeIfPlaceOpens,
    mine,
    going,
    joinLink,
    findPeople,
    bookFor,
    cancelFor,
    returnUse,
    ...missTools,
    day,
    dayLocations,
    classList,
    roster,
    offerPlace,
    moveUpWaitlist,
    careOf,
    markAttended,
    undoAttended,
    markNoShow,
    markAll,
    // The day of a class (stage 173).
    ...onTheDayTools,
    nextClasses,
    move,
    cancelClass,
    family,
    bookAppointment,
    moveAppointment,
    cancelAppointment,
    cancelAppointmentByUs,
    freeSessionTakeOff,
    markAppointment,
    excuseAppointment,
    reassignAppointment,
    staffMemberDay,
    // One to ones a member books, a coach's own day and the set-up screen (stage 152).
    ...memberOneToOneTools,
    ...coachOneToOneTools,
    ...weeklyOneToOneTools,
    ...coverTools,
    ...coachAskTools,
    ...reviewTools,
    ...oneToOneSetupTools,
    // A page about each coach (stage 186).
    ...coachPageTools,
    // What to bring and the house rules (stage 179).
    ...bringTools,
    // Asking for a place in a class type that is asked for first (stage 157, ADR 2172).
    ...askTools,
    // Rooms a member books, the desk's day of a room, and the set-up screen (stage 158).
    ...memberRoomTools,
    ...staffRoomTools,
    ...roomSetupTools,
    screenClasses,
    repeats,
    repeatFor,
    repeatSet,
    bookDates,
    repeatSkip,
    repeatStop,
    repeatFollow,
    changeOptions,
    change,
    repeatsFor,
    repeatSetFor,
    repeatStopFor,
    // Make-up classes (stage 182).
    ...makeUpTools,
    ...freeClassTools,
    // Which of what they hold pays for a class, for them to change (stage 182).
    payWith,
    withAdult,
    setAdult,
  },
  automations: {
    ...bookingsAutomations,
    ...weeklyAutomations,
    ...coachAskAutomations,
    ...reviewAutomations,
  },
  dashboards: bookingsDashboards,
  parts: {
    // Which plans have a regular review (stage 174): "every 5 weeks, for people on Coached".
    planReviews: {
      label: "Regular reviews with a plan",
      description: "A one to one that people on the plans chosen are due every few weeks.",
      needs: ["memberships"],
      permissions: { read: ["memberships.plan", "memberships.membership"] },
      fields: {
        service: {
          reviewPlans: {
            type: "relation",
            label: "Regular review: for people on",
            to: "memberships.plan",
            many: true,
            description: "The plans it comes with. Empty: nobody is due one.",
            personApproves: true,
          },
        },
      },
    },
    // Gear people buy (stage 179): a size or colour from the shop, at its price there.
    shopGear: {
      label: "Gear from the shop",
      description:
        "Gear a class needs can be bought with the booking, at the shop's price, or borrowed while " +
        "there is one left.",
      needs: ["shop"],
      permissions: { read: ["shop.item", "shop.variant", "shop.hire"] },
      fields: {
        gear: {
          buy: {
            type: "relation",
            label: "Buy from the shop",
            to: "shop.variant",
            description: "What they buy when they have none. Empty: it is not sold.",
            personApproves: true,
          },
          lend: {
            type: "relation",
            label: "Borrowed from",
            to: "shop.hire",
            description:
              "What is lent when they borrow: one is kept for them, and none is offered once they " +
              "are all out. Empty: nobody counts them.",
          },
        },
      },
    },
    // Which plans a price for people on a plan is for (stage 183, ADR 2430).
    planPrices: {
      label: "Prices for some plans",
      description: "Says which plans a class's or a service's price for people on a plan is for.",
      needs: ["memberships"],
      permissions: { read: ["memberships.plan"] },
      fields: {
        classtype: PRICE_PLANS,
        service: PRICE_PLANS,
      },
    },
    planGear: {
      label: "Gear that comes with a plan",
      description: "Gear is free to borrow or buy for whoever holds one of the plans chosen.",
      needs: ["memberships"],
      permissions: { read: ["memberships.plan"] },
      fields: {
        gear: {
          freeWith: {
            type: "relation",
            label: "Free with",
            to: "memberships.plan",
            many: true,
            description: "The plans it is free with. Empty: none.",
            personApproves: true,
          },
        },
      },
    },
  },
  // Staff screens in the product's admin (stage 47, ADR 0660): the front desk, and a class's list
  // (a tab on the class, and in the navigation for a coach, who opens today's classes there). Each
  // is gated by the tools that decide who may work it (its main read and the write it is for; the
  // host refuses the rest): the desk, any member of staff or a coach granted `bookings:desk`; the
  // list, the coach role or any member (a viewer cannot tick). Never a customer's tool.
  screens: {
    // The staff timetable (stage 96 step 7): the week's classes from the day view; a class opens
    // its class list. In the gym's menu as "Timetable", in place of the classes' list.
    timetable: {
      label: "Timetable",
      block: "bookings-staff-timetable",
      export: "StaffTimetable",
      width: "wide",
      skeleton: "calendar",
      place: { key: "bookings", order: 5 },
      opens: ["day"],
    },
    desk: {
      label: "Front desk",
      block: "bookings-desk",
      export: "FrontDesk",
      width: "narrow",
      skeleton: "list",
      place: { key: "bookings", order: 10 },
      opens: ["findPeople", "bookFor"],
    },
    classList: {
      label: "Class list",
      block: "bookings-class-list",
      export: "TodayClassList",
      width: "wide",
      skeleton: "list",
      place: { key: "bookings", order: 20 },
      opens: ["roster", "markAttended"],
      usesIfInstalled: ["levels"],
      record: { object: "bookings.class", as: "classId", tab: "bookings" },
    },
    // The late cancels and no-shows of the last days, to let someone off (stage 164).
    toSort: {
      label: "Missed and late",
      block: "bookings-misses",
      export: "BookingsToSort",
      width: "wide",
      skeleton: "table",
      place: { key: "bookings", order: 22 },
      opens: ["missed", "letOff"],
    },
    // The same of one person, on their page.
    personMisses: {
      label: "Missed and late",
      block: "bookings-misses",
      export: "PersonMisses",
      width: "standard",
      skeleton: "list",
      opens: ["missed", "letOff"],
      record: { object: "person", as: "personId", tab: "bookings", order: 30 },
    },
    // Who has a class every week (stage 166), beside its list, for the desk.
    classWeekly: {
      label: "Every week",
      block: "bookings-weekly",
      export: "ClassWeekly",
      width: "narrow",
      skeleton: "list",
      opens: ["repeatsFor", "repeatSetFor", "repeatStopFor"],
      record: { object: "bookings.class", as: "classId", tab: "bookings" },
    },
    personWeekly: {
      label: "Every week",
      block: "bookings-weekly",
      export: "PersonWeekly",
      width: "narrow",
      skeleton: "list",
      opens: ["repeatsFor", "repeatStopFor"],
      record: { object: "person", as: "personId", tab: "bookings" },
    },
    // Today's classes on Today (stage 96 step 7): still to run and done, from the day view. Placed
    // in no menu: it leads Today's page (ADR 1410) for whoever reads the day.
    today: {
      label: "Today's classes",
      block: "bookings-today",
      export: "TodayClasses",
      width: "standard",
      skeleton: "list",
      onToday: { lead: true, order: 10 },
      opens: ["day"],
    },
    // Who has asked for a place (stage 157, ADR 2172), answered Yes or No on Today. Nothing asked
    // shows nothing.
    asks: {
      label: "Asked for a place",
      block: "bookings-today",
      export: "TodayAsks",
      width: "standard",
      skeleton: "list",
      onToday: { lead: true, order: 5 },
      opens: ["placeAsks", "answerPlace"],
    },
    // A class with too few people that staff decide on (stage 173): Keep it, or Call it off.
    small: {
      label: "Too few booked",
      block: "bookings-today",
      export: "TodaySmallClasses",
      width: "standard",
      skeleton: "list",
      onToday: { lead: true, order: 4 },
      opens: ["smallClasses", "keepClass", "cancelClass"],
    },
    // Who has a plan and has stopped coming (stage 173), until somebody has dealt with it.
    stopped: {
      label: "Stopped coming",
      block: "bookings-today",
      export: "TodayStoppedComing",
      width: "standard",
      skeleton: "list",
      onToday: { lead: false, order: 40 },
      opens: ["stoppedComing", "stoppedDone"],
    },
    // A person's own one to ones on a day, on their phone (stage 152): open one, mark it done or
    // not come, book the next.
    oneToOnes: {
      label: "My one to ones",
      block: "bookings-coach-day",
      export: "CoachDay",
      width: "narrow",
      skeleton: "list",
      place: { key: "bookings", order: 25 },
      opens: ["coachOneToOnes", "coachMark", "coachWeeklyTimes", "coachReviews"],
    },
    // Who is due a regular review with the signed-in coach (stage 174), on Today.
    todayReviews: {
      label: "Reviews due",
      block: "bookings-coach-day",
      export: "TodayReviews",
      width: "narrow",
      skeleton: "list",
      onToday: { lead: true, order: 7 },
      opens: ["coachReviews", "coachMark"],
    },
    // One to ones booked with somebody who is away (stage 174, ADR 2346): on Today, and the page
    // that gives each to somebody free.
    todayCover: {
      label: "To cover",
      block: "bookings-cover",
      export: "TodayCover",
      width: "standard",
      skeleton: "list",
      onToday: { lead: true, order: 6 },
      opens: ["coverNeeded", "coverSave"],
    },
    cover: {
      label: "Cover a {term:staffmember}",
      block: "bookings-cover",
      export: "CoverACoach",
      width: "standard",
      skeleton: "table",
      place: { key: "bookings", order: 24 },
      opens: ["coverNeeded", "coverBookings", "coverSave"],
    },
    // Asked about a coach (stage 174, ADR 2344): answered on Today; and who somebody's coach is,
    // with the one to ones kept for them every week, on their page.
    coachAsks: {
      label: "Asked about a {term:staffmember}",
      block: "bookings-coach-asks",
      export: "TodayCoachAsks",
      width: "standard",
      skeleton: "list",
      onToday: { lead: true, order: 6 },
      opens: ["coachAsks", "answerCoachAsk"],
    },
    personCoach: {
      label: "One to ones",
      block: "bookings-coach-asks",
      export: "PersonCoach",
      width: "narrow",
      skeleton: "form",
      opens: ["personCoach", "personCoachSave", "weeklyTimesFor", "weeklyTimeStop"],
      record: { object: "person", as: "personId", tab: "bookings", order: 20 },
    },
    // What a coach says about themselves on their own page (stage 186, ADR 2462).
    myPage: {
      label: "My page",
      block: "bookings-coach-words",
      export: "MyCoachPage",
      width: "narrow",
      skeleton: "form",
      place: { key: "bookings", order: 26 },
      opens: ["myCoachPage", "myCoachPageSave"],
    },
    // The same page on the coach's profile: what shows, and words waiting for somebody's yes.
    coachWords: {
      label: "Their page",
      block: "bookings-coach-words",
      export: "CoachWords",
      width: "narrow",
      skeleton: "form",
      opens: ["coachWords", "coachWordsCheck"],
      record: {
        object: "bookings.staffmember",
        as: "staffMemberId",
        tab: "overview",
        covers: ["bioWaiting"],
      },
    },
    // Setting up what customers book one to one (stage 152, ADR 2123).
    oneToOneSetup: {
      label: "One to ones",
      block: "bookings-one-to-one-setup",
      export: "OneToOneSetup",
      width: "standard",
      skeleton: "table",
      place: { key: "bookings", order: 60 },
      opens: ["oneToOneSetup", "oneToOneSave"],
    },
    // House rules, what people need and what is good to know (stage 179, ADR 2390).
    bringSetup: {
      label: "House rules and gear",
      block: "bookings-bring-setup",
      export: "BringSetup",
      width: "standard",
      skeleton: "table",
      place: { key: "bookings", order: 65 },
      opens: ["bringSetup", "houseRulesSave", "bringSave"],
    },
    // Class settings (stage 153, ADR 2132): every setting of this pack as sentences, in Settings in
    // place of the host's list of them, for whoever sets the classes up and may change settings.
    settings: {
      label: "Class settings",
      block: "bookings-settings",
      export: "ClassSettings",
      width: "standard",
      skeleton: "form",
      onSettings: true,
      writes: ["bookings.classtype"],
    },
    // A class type's own rules, on its page: only what differs from Class settings.
    classTypeRules: {
      label: "Its own rules",
      block: "bookings-settings",
      export: "ClassTypeRules",
      width: "narrow",
      skeleton: "form",
      writes: ["bookings.classtype"],
      record: {
        object: "bookings.classtype",
        as: "classTypeId",
        tab: "overview",
        covers: [
          "opensDays",
          "opensMinute",
          "closesMinutes",
          "lateMinutes",
          "nightBeforeMinute",
          "nightCutoffMinute",
          "afterFree",
          "lateFee",
          "noShowFee",
          "promotionMinutes",
          "waitlistWay",
          "answerMinutes",
          "waitlistMost",
          "reminderMinutes",
          "dropInPrice",
          "staffOnly",
          "askFirst",
          ...Object.keys(classTypeDayFields),
          "agesFrom",
          "agesTo",
          "agesIn",
          "adultUnder",
          "adultMost",
          "adultPlace",
          NEEDS.field,
        ],
      },
    },
    // The rooms on a day (stage 158): who has each, booking someone in, and keeping one for
    // something else.
    roomDay: {
      label: "Rooms",
      block: "bookings-room-day",
      export: "RoomDay",
      width: "wide",
      skeleton: "calendar",
      place: { key: "bookings", order: 15 },
      opens: ["roomDay", "roomFor"],
    },
    // A person's make-up classes (stage 182), for the desk: add one or take one off, with a reason.
    personMakeUps: {
      label: "Make-up classes",
      block: "bookings-make-ups",
      export: "PersonMakeUps",
      width: "narrow",
      skeleton: "list",
      opens: ["makeUpsFor", "makeUpGive"],
      record: { object: "person", as: "personId", tab: "bookings" },
    },
    // Setting rooms up: what customers book, for how much, and which plans include it, where the
    // business has plans.
    roomSetup: {
      label: "Room settings",
      block: "bookings-room-setup",
      export: "RoomSetup",
      width: "standard",
      skeleton: "list",
      place: { key: "bookings", order: 65 },
      opens: ["roomSetup", "roomSave"],
      usesIfInstalled: ["memberships"],
    },
  },
  // Today's classes on a screen on the wall (stage 83 step 5; decision 17): from the booking
  // system's loaded timetable, about no one person, so the TV's remote may choose it.
  screenViews: {
    classes: {
      label: "Today's classes",
      description:
        "Today's classes from the loaded timetable: times, names and {term:staffmembers}.",
      block: "bookings-screen-classes",
      export: "ClassesView",
      read: "screenClasses",
      selfSelect: true,
    },
  },
  // Its sections of My account (stage 48, ADR 0710): shown to a member with a booking, or whose
  // child linked to them has one (a booking opens to guardians). What they are booked into, first
  // (stage 96 step 8), then the timetable to book from.
  portal: {
    mine: {
      label: "My bookings",
      web: { block: "bookings-timetable", export: "MyBookings" },
      native: { block: "bookings-native-timetable", export: "BookingsScreen" },
      order: 9,
      has: ["bookings.booking"],
    },
    bookings: {
      label: "Timetable",
      web: { block: "bookings-timetable", export: "Timetable" },
      native: { block: "bookings-native-timetable", export: "TimetableScreen" },
      order: 10,
      has: ["bookings.booking"],
    },
    // On the website (stage 152). The phone app has them under Book instead.
    oneToOnes: {
      label: "One to ones",
      web: { block: "bookings-one-to-ones", export: "OneToOnes" },
      order: 11,
      has: ["bookings.appointment", "bookings.booking"],
    },
    // On the website (stage 158); in the phone app they are under Book.
    rooms: {
      label: "Rooms",
      web: { block: "bookings-rooms", export: "Rooms" },
      order: 12,
      has: ["bookings.roombooking", "bookings.booking"],
    },
    // A page about each coach (stage 186). The phone app opens them from a class and from Home.
    coaches: {
      label: "{Term:staffmembers}",
      web: { block: "bookings-coaches", export: "CoachList" },
      order: 13,
      has: ["bookings.booking", "bookings.appointment"],
    },
  },
});
