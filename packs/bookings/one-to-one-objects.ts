// The records beside a one to one (stage 174): the same time held every week, a free one the
// business owes, who somebody's coach is, and what somebody has asked about their coach. The tools
// are in one-to-ones-weekly.ts, one-to-ones-cover.ts and one-to-ones-asks.ts.
import type { ObjectSpec } from "@composable-os/sdk";

export const WEEKLY = "bookings.weeklytime";
export const WEEKLY_MISS = "bookings.weeklymiss";
export const FREE_SESSION = "bookings.freesession";
export const COACH_ASK = "bookings.coachask";
export const CLIENT_COACH = "bookings.clientcoach";

/** Why one week of a weekly time was not booked. */
export const MISS_REASONS = [
  { value: "away", label: "The {term:staffmember} is away" },
  { value: "closed", label: "The {term:business} is closed" },
  { value: "busy", label: "The time was not free" },
  { value: "nothing_pays", label: "Nothing they hold pays for it" },
  { value: "on_hold", label: "Their bookings are on hold" },
  { value: "other", label: "Another rule stopped it" },
] as const;
export type MissReason = (typeof MISS_REASONS)[number]["value"];

export const oneToOneObjects = {
  // The same day and time every week with one coach (ADR 2341). Its bookings are made as each
  // week's booking opens, by the pack's own automation, and are ordinary ones: the host judges each.
  weeklytime: {
    label: "Same time every week",
    plural: "Same time every week",
    icon: "calendar-sync",
    titleField: "title",
    titleDefault: { from: ["service", "person"] },
    description:
      "A client's day and time every week with one {term:staffmember}, from a day, until a day or " +
      "with no end. Each week is booked as booking opens, from their pass or membership.",
    navigation: "none",
    fields: {
      title: { type: "text", label: "Title" },
      // Not required, so that erasing the client keeps the business's own record of it.
      person: { type: "relation", label: "Client", to: "person" },
      service: { type: "relation", label: "Service", to: "bookings.service", required: true },
      lengthOption: { type: "relation", label: "Length", to: "bookings.servicelength" },
      staffMember: {
        type: "relation",
        label: "{Term:staffmember}",
        to: "bookings.staffmember",
        required: true,
      },
      location: {
        type: "relation",
        label: "Location",
        to: "location",
        required: true,
        description: "Where it is held.",
      },
      weekday: { type: "number", label: "Weekday", format: "weekday", required: true },
      minute: { type: "number", label: "Local start time", format: "timeOfDay", required: true },
      minutes: { type: "number", label: "Length (minutes)", min: 1, max: 1_440, required: true },
      // Its location's: the host writes it when it is made.
      timezone: { type: "timezone", label: "Time zone" },
      secondPerson: { type: "relation", label: "Second person", to: "person", readOnly: true },
      secondName: { type: "text", label: "Second person's name", readOnly: true },
      from: { type: "date", label: "From", required: true },
      until: { type: "date", label: "Until", description: "Empty: no end." },
      keepPaused: {
        type: "boolean",
        label: "Kept while they are paused",
        description:
          "While their membership is paused nobody else is given the time. Off: it ends then.",
        default: false,
      },
      state: {
        type: "select",
        label: "State",
        track: "timeline",
        options: [
          { value: "active", label: "On" },
          { value: "ended", label: "Stopped" },
        ],
      },
      through: {
        type: "date",
        label: "Looked at up to",
        readOnly: true,
        description: "The last week booked, or left out and told.",
      },
      holding: {
        type: "boolean",
        label: "Kept for them",
        readOnly: true,
        description:
          "Whether nobody else can book the time: while something they hold pays, or while they " +
          "are paused and the {term:staffmember} keeps it.",
        default: true,
      },
      toldUnpaid: {
        type: "boolean",
        label: "Told that it is not being booked",
        readOnly: true,
        internal: true,
        default: false,
      },
      endedFor: {
        type: "select",
        label: "Why it stopped",
        readOnly: true,
        options: [
          { value: "asked", label: "Somebody stopped it" },
          { value: "paused", label: "They paused" },
        ],
      },
      setBy: { type: "user", label: "Set by", readOnly: true },
    },
    states: {
      field: "state",
      initial: "active",
      create: { requires: ["person"] },
      moves: [{ from: "active", to: "ended", by: ["staff", "customer", "host"], final: true }],
    },
    located: { field: "location" },
    customer: {
      field: "person",
      read: [
        "person",
        "service",
        "lengthOption",
        "staffMember",
        "location",
        "weekday",
        "minute",
        "minutes",
        "timezone",
        "from",
        "until",
        "holding",
        "state",
      ],
      write: ["state"],
      guardians: { write: true },
    },
    // One client has a {term:staffmember}'s day and time.
    unique: [{ fields: ["staffMember", "weekday", "minute"], states: ["active"] }],
    indexes: [["person", "state"], ["staffMember", "state"], ["state"]],
  },
  // A week of it that was not booked, and why: made once for each, so it is told once.
  weeklymiss: {
    label: "Week not booked",
    plural: "Weeks not booked",
    icon: "calendar-x",
    titleField: "title",
    titleDefault: { from: ["service", "person"] },
    description: "One week of a time kept every week that was not booked, and why.",
    navigation: "none",
    fields: {
      title: { type: "text", label: "Title" },
      weekly: {
        type: "relation",
        label: "Same time every week",
        to: "bookings.weeklytime",
        required: true,
      },
      person: { type: "relation", label: "Client", to: "person" },
      service: { type: "relation", label: "Service", to: "bookings.service", required: true },
      staffMember: {
        type: "relation",
        label: "{Term:staffmember}",
        to: "bookings.staffmember",
        required: true,
      },
      date: { type: "date", label: "Date", required: true },
      startsAt: { type: "datetime", label: "Would have started", required: true },
      reason: {
        type: "select",
        label: "Why",
        required: true,
        options: MISS_REASONS.map((reason) => ({ ...reason })),
      },
    },
    unique: [{ fields: ["weekly", "date"] }],
    customer: {
      field: "person",
      read: ["person", "weekly", "service", "staffMember", "date", "startsAt", "reason"],
      write: [],
      guardians: {},
    },
    indexes: [["weekly", "startsAt"]],
  },
  // One session the business gives for one it cancelled late (ADR 2342): an allowance of one use.
  freesession: {
    label: "Free session",
    plural: "Free sessions",
    icon: "gift",
    titleField: "title",
    description:
      "One free session a client has because the {term:business} cancelled one of theirs late: " +
      "theirs alone, for the same one to one.",
    navigation: "none",
    fields: {
      title: { type: "text", label: "Title", readOnly: true },
      person: { type: "relation", label: "Client", to: "person", readOnly: true },
      uses: { type: "number", label: "Sessions", default: 1, readOnly: true, internal: true },
      services: {
        type: "relation",
        label: "For",
        to: "bookings.service",
        many: true,
        readOnly: true,
      },
      cancelled: {
        type: "relation",
        label: "For the one cancelled",
        to: "bookings.appointment",
        readOnly: true,
      },
      state: {
        type: "select",
        label: "State",
        track: "timeline",
        options: [
          { value: "ready", label: "Theirs" },
          { value: "taken_off", label: "Taken off" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "ready",
      moves: [
        {
          from: "ready",
          to: "taken_off",
          by: ["host"],
          tools: ["freeSessionTakeOff", "cancelAppointmentByUs"],
          final: true,
        },
      ],
    },
    // One for each one cancelled, however often the cancel is asked for.
    unique: [{ fields: ["cancelled"], states: ["ready"] }],
    allowance: {
      holds: {
        person: "person",
        uses: "uses",
        per: "total",
        live: ["ready"],
        spendsOn: {
          object: "appointment",
          when: [{ field: "serviceId", in: "services", empty: "none" }],
        },
      },
    },
    customer: {
      field: "person",
      read: ["title", "person", "services", "state"],
      write: [],
      guardians: {},
    },
    timelineLinks: ["person"],
    indexes: [["person", "state"]],
  },
  // "Your coach" (ADR 2344): who somebody mostly sees. It opens nothing to the coach.
  clientcoach: {
    label: "Somebody's {term:staffmember}",
    plural: "Who has which {term:staffmember}",
    icon: "user-check",
    titleField: "title",
    titleDefault: { from: ["person", "staffMember"] },
    description:
      "Who somebody's {term:staffmember} is, set by staff. It says who, and gives nobody more to see.",
    navigation: "none",
    fields: {
      title: { type: "text", label: "Title" },
      person: { type: "relation", label: "Person", to: "person" },
      staffMember: {
        type: "relation",
        label: "{Term:staffmember}",
        to: "bookings.staffmember",
        required: true,
      },
    },
    unique: [{ fields: ["person"] }],
    customer: {
      field: "person",
      read: ["person", "staffMember"],
      write: [],
      guardians: {},
    },
    indexes: [["staffMember"]],
  },
  // What somebody asked about their coach (ADR 2344): a different one, or this one as theirs. It is
  // for whoever manages the coaches, and is on no page the coach reads, the person's own included.
  coachask: {
    label: "Asked about a {term:staffmember}",
    plural: "Asked about {term:staffmembers}",
    icon: "message-circle-question",
    titleField: "title",
    description:
      "Somebody asked for a different {term:staffmember}, or for one to be theirs. Whoever manages " +
      "the {term:staffmembers} answers it; the {term:staffmember} is not told.",
    navigation: "none",
    fields: {
      title: { type: "text", label: "Title", readOnly: true },
      person: { type: "relation", label: "Person", to: "person", required: true },
      kind: {
        type: "select",
        label: "What they asked",
        required: true,
        options: [
          { value: "different", label: "A different {term:staffmember}" },
          { value: "mine", label: "This one as theirs" },
        ],
      },
      appointment: {
        type: "relation",
        label: "The booking",
        to: "bookings.appointment",
        description: "The booking they asked it on. Empty: none.",
      },
      staffMember: {
        type: "relation",
        label: "Who they would like",
        to: "bookings.staffmember",
        description: "Empty: anyone else.",
      },
      state: {
        type: "select",
        label: "State",
        track: "timeline",
        options: [
          { value: "open", label: "To answer" },
          { value: "done", label: "Done" },
          { value: "declined", label: "Not this time" },
          { value: "withdrawn", label: "Taken back" },
        ],
      },
      answeredAt: { type: "datetime", label: "Answered", readOnly: true },
      answeredBy: { type: "user", label: "Answered by", readOnly: true },
      madeBy: {
        type: "relation",
        label: "Asked by ({term:customer})",
        to: "person",
        readOnly: true,
      },
    },
    states: {
      field: "state",
      initial: "open",
      moves: [
        { from: "open", to: "done", by: ["staff"], final: true },
        { from: "open", to: "declined", by: ["staff"], final: true },
        { from: "open", to: "withdrawn", by: ["customer"], final: true },
      ],
    },
    unique: [{ fields: ["person", "kind"], states: ["open"] }],
    customer: {
      field: "person",
      read: ["person", "kind", "appointment", "staffMember", "state"],
      write: ["kind", "appointment", "staffMember", "state"],
      createOnly: ["kind", "appointment", "staffMember"],
      guardians: { write: true, madeBy: "madeBy" },
    },
    indexes: [["state"], ["person", "state"]],
  },
} satisfies Record<string, ObjectSpec>;
