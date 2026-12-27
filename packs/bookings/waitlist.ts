// How a class's waitlist gives out its places (stage 165, ADRs 2250 to 2253): what the business
// chooses, for itself and for a class type, and what the host writes on a booking as it does it.
// The rules are the host's (`claims.waitlist`): this file only says where each choice and each
// answer is kept. The tools are in waitlist-tools.ts.
import type { FieldManifest, ObjectSpec, WaitlistSpec, WindowBound } from "@composable-os/sdk";

/** What happens to a place that comes free, in the words a sentence about it uses. */
export const WAITLIST_WAY_OPTIONS = [
  { value: "next", label: "goes to the next person" },
  { value: "ask", label: "is offered to the next person" },
  { value: "all", label: "goes to the first to say yes" },
];

/** The object whose records are the bells: "tell me if a place opens". */
export const PLACE_BELL = "placebell";

const wayDescription =
  "Before the waitlist stops. The next person is booked in without being asked; or is asked, " +
  "and the place is kept for them while they decide; or everyone waiting is told, and the first " +
  "to say yes has it.";

const answerDescription =
  "How long someone asked about a place has to say yes, before the next person is asked. It is " +
  "never longer than the waitlist itself runs.";

const mostDescription =
  "Once this many are waiting for a class, {term:customers} cannot join its waitlist. Staff still " +
  "can add someone.";

/** A class type's own values, beside `promotionMinutes`. Empty: the organisation's. */
export const waitlistTypeFields = {
  waitlistWay: {
    type: "select",
    label: "When a place comes free, it",
    options: WAITLIST_WAY_OPTIONS,
    description: `${wayDescription} Empty: the organisation's setting.`,
    personApproves: true,
  },
  answerMinutes: {
    type: "number",
    label: "Time to say yes (minutes)",
    description: `${answerDescription} Empty: the organisation's setting.`,
    min: 5,
    max: 2_880,
    step: 1,
    personApproves: true,
  },
  waitlistMost: {
    type: "number",
    label: "Most on the waitlist",
    description: `${mostDescription} Empty: the organisation's setting.`,
    min: 1,
    max: 200,
    step: 1,
    personApproves: true,
  },
} satisfies Record<string, FieldManifest>;

/** The organisation's, each starting as a waitlist always was. A new gym's setup sets more. */
export const waitlistSettings = {
  waitlistWay: {
    type: "select" as const,
    label: "When a place comes free, it",
    description: wayDescription,
    options: WAITLIST_WAY_OPTIONS,
    default: "next",
    personApproves: true,
  },
  answerMinutes: {
    type: "number" as const,
    label: "Time to say yes (minutes)",
    description: answerDescription,
    default: 60,
    min: 5,
    max: 2_880,
    step: 1,
    personApproves: true,
  },
  askQuietFrom: {
    type: "number" as const,
    label: "Nobody is asked from (minutes after midnight)",
    description:
      "From this time of day nobody is asked about a place: it is kept until the quiet hours end, " +
      "and the time to say yes starts when they are asked. 1,260 is 9:00 pm. The same as the end: " +
      "people are asked at any hour.",
    default: 1_260,
    min: 0,
    max: 1_439,
    step: 1,
    personApproves: true,
  },
  askQuietUntil: {
    type: "number" as const,
    label: "Nobody is asked until (minutes after midnight)",
    description: "When people are asked about places again. 420 is 7:00 am.",
    default: 420,
    min: 0,
    max: 1_439,
    step: 1,
    personApproves: true,
  },
  waitlistMost: {
    type: "number" as const,
    label: "Most on the waitlist",
    description: `${mostDescription} Empty: no limit.`,
    min: 1,
    max: 200,
    step: 1,
    personApproves: true,
  },
  dropFreeMinutes: {
    type: "number" as const,
    label: "Moved in late: cancel for free for (minutes)",
    description:
      "Someone who gets a place from the waitlist when cancelling for free is over, or nearly, " +
      "may still cancel for free for this long, until the class starts. Empty: they have the same " +
      "time as everyone.",
    min: 1,
    max: 1_440,
    step: 1,
    personApproves: true,
  },
};

const stamp = (label: string, description: string) => ({
  type: "datetime" as const,
  label,
  readOnly: true,
  description,
});

/** What the host writes on a booking as its waitlist runs. */
export const waitlistBookingFields = {
  queuedAt: stamp(
    "Waiting since",
    "Set when staff move them to the front: their turn. Empty, it is when they joined.",
  ),
  askedAt: stamp(
    "Asked about a place",
    "When they were asked if they want a place that came free.",
  ),
  answerBy: stamp("Say yes by", "Until when the place is kept for them."),
  answer: {
    type: "select",
    label: "Answer",
    readOnly: true,
    options: [
      { value: "yes", label: "Yes" },
      { value: "no", label: "No thanks" },
      { value: "no_answer", label: "Did not answer" },
    ],
    description: "What they said the last time they were asked.",
  },
  answeredAt: stamp("Answered", "When they answered, or their time ran out."),
  toldAt: stamp("Told of a free place", "When they were told a place was free to whoever took it."),
  freeUntil: stamp(
    "Cancel for free until",
    "They got their place late, so they may still cancel for free until then.",
  ),
} satisfies Record<string, FieldManifest>;

/** The fields of it a member reads of their own booking. */
export const WAITLIST_READ = ["askedAt", "answerBy", "answer", "answeredAt", "toldAt", "freeUntil"];

/** The waitlist's own moment: when it stops, and a free place is anyone's. */
const stops: WindowBound = {
  at: "class.startsAt",
  minutesBefore: { field: "class.classType.promotionMinutes", setting: "promotionMinutes" },
};

/** The booking's waitlist; `late` is when a cancel becomes late for everyone. */
export const waitlistSpec = (late: WindowBound): WaitlistSpec => ({
  state: "waiting",
  promote: "booked",
  until: stops,
  promotedAt: "promotedAt",
  passedOverAt: "passedOverAt",
  passedOverReason: "passedOverReason",
  order: "queuedAt",
  most: { field: "class.classType.waitlistMost", setting: "waitlistMost" },
  drop: { until: "freeUntil", minutes: { setting: "dropFreeMinutes" }, late },
  offers: {
    way: { field: "class.classType.waitlistWay", setting: "waitlistWay" },
    minutes: { field: "class.classType.answerMinutes", setting: "answerMinutes" },
    quiet: { from: "askQuietFrom", until: "askQuietUntil", zone: "class.timezone" },
    askedAt: "askedAt",
    answerBy: "answerBy",
    answer: "answer",
    answeredAt: "answeredAt",
    toldAt: "toldAt",
    watch: {
      object: PLACE_BELL,
      on: "class",
      person: "person",
      active: "active",
      toldAt: "toldAt",
    },
  },
});

/**
 * "Tell me if a place opens" (stage 165, ADR 2250): somebody who wants to hear of a place in a
 * full class without waiting for it. It holds nothing and is never booked in by itself.
 */
export const placeBell: ObjectSpec = {
  label: "Place alert",
  plural: "Place alerts",
  icon: "bell",
  titleField: "title",
  titleDefault: { from: ["person"] },
  description:
    "Someone who asked to be told if a place opens in a full class. They are not on its waitlist.",
  fields: {
    title: { type: "text", label: "Title" },
    person: { type: "relation", label: "Person", to: "person", required: true },
    class: { type: "relation", label: "Class", to: "bookings.class", required: true },
    active: {
      type: "boolean",
      label: "Tell them",
      description: "On while they want to be told.",
    },
    toldAt: stamp("Told of a free place", "When they were last told that a place was free."),
  },
  unique: [{ fields: ["person", "class"] }],
  customer: {
    field: "person",
    read: ["person", "class", "active", "toldAt"],
    write: ["class", "active"],
    createOnly: ["class"],
    guardians: { write: true },
  },
  indexes: [["class"]],
};
