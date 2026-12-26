// Rooms members book by time (stage 158; ADRs 2180 to 2183): a room's own rules, its lengths and
// prices, a booking of one and a time staff keep for something else. Every rule is the host's,
// declared here: what shares the room and what takes it whole (`occupies.people`), the times it can
// be booked and the most one person has of it (`occupies.open`), what pays (`allowance`), and until
// when a cancel or a move is free (the states' windows).
import {
  AGES,
  ageFields,
  anywayFields,
  type FieldSpec,
  GEAR_CHOICES,
  gearChoiceFields,
  NEEDS,
  needsField,
  type ObjectSpec,
} from "@composable-os/sdk";

/** What a booked room's bookings hold it in: booked, and once they have come. */
const LIVE = ["booked", "attended"];

const count = (label: string, description: string, min = 1, max = 1_000) =>
  ({ type: "number", label, description, min, max, step: 1, personApproves: true }) as const;

/** What a room says about being booked by its members; `index.ts` spreads it into the room. */
export const roomBookingFields = {
  about: { type: "longText", label: "About it" },
  photo: { type: "image", label: "Photo" },
  // Off until a person turns it on: a room made before members could book one stays the staff's.
  bookable: {
    type: "boolean",
    label: "{Term:customers} can book it",
    description:
      "{Term:customers} book it themselves in the app and on the website. While it is on, a class " +
      "or a one to one never shares it with anything else. Turning it on is refused while two " +
      "things still to come overlap in it.",
    default: false,
    personApproves: true,
  },
  byPlace: {
    type: "boolean",
    label: "Booked by the place",
    description:
      "On: people who booked separately share it, up to the most people. Off: one booking has " +
      "the whole room.",
    default: false,
    personApproves: true,
  },
  most: {
    ...count("Most people", "The most in it at once, or in one booking of the whole room."),
    default: 2,
  },
  step: {
    type: "number",
    label: "Starts every (minutes)",
    description: "15, 30 or 60: on the hour and every this many minutes after it.",
    default: 30,
    min: 15,
    max: 60,
    step: 15,
  },
  keepFree: {
    type: "number",
    label: "Kept free after (minutes)",
    description: "Kept free after each booking, to clean or to change over.",
    default: 0,
    min: 0,
    max: 240,
    step: 5,
  },
  aheadDays: {
    ...count("Book up to (days ahead)", "How far ahead {term:customers} book it.", 0, 365),
    default: 14,
  },
  mostDay: {
    ...count("Most a day", "How many times one person books it in a day. Empty: any number."),
    default: 1,
  },
  mostWeek: count("Most a week", "How many times one person books it in a week. Empty: any."),
  backToBack: {
    type: "boolean",
    label: "Back to back",
    description: "Whether one person may book two times straight after each other.",
    default: false,
    personApproves: true,
  },
  changeMinutes: {
    type: "number",
    label: "Free to cancel or move until (minutes before)",
    description:
      "After that, {term:customers} cannot cancel or move it themselves (240: 4 hours before).",
    default: 240,
    min: 0,
    max: 10_080,
    personApproves: true,
  },
  payThere: {
    type: "boolean",
    label: "Can be paid for at the {term:business}",
    description:
      "Someone whose plan does not include it books it and pays its price when they come. Off: " +
      "only a plan that includes it books it.",
    default: true,
    personApproves: true,
  },
  // Whether one may be booked and paid for later (the allowance's `owed`, ADR 2120): always for
  // staff; {term:customers} only where it is theirs to book, which the host sees to first.
  owable: { type: "formula", label: "Booked now, paid for later", expression: "true" },
  ...ageFields(),
  // A level or a skill they need first (stage 157, ADR 2170).
  ...needsField(),
} as const satisfies Record<string, FieldSpec>;

/** What anyone reads of a room, before they book it. Its name and hours were public already. */
export const ROOM_READ = [
  "name",
  "hours",
  "about",
  "photo",
  "bookable",
  "byPlace",
  "most",
  "changeMinutes",
  "payThere",
  AGES.from,
  AGES.to,
  AGES.in,
  NEEDS.field,
];

const price = (label: string, description: string) =>
  ({ type: "currency", label, description, min: 0, personApproves: true }) as const;

const LENGTH_READ = ["title", "room", "minutes", "price", "otherPrice", "extraPrice"];
const PRICE_READ = ["length", "weekdays", "fromMinute", "untilMinute", "price", "otherPrice"];

const WEEKDAYS = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday" },
  { value: "thu", label: "Thursday" },
  { value: "fri", label: "Friday" },
  { value: "sat", label: "Saturday" },
  { value: "sun", label: "Sunday" },
];

export const roomObjects = {
  // How long a room is booked for, and what that costs.
  roomlength: {
    label: "Room length",
    plural: "Room lengths",
    icon: "timer",
    titleField: "title",
    titleDefault: { from: ["room"] },
    description: "One length a room can be booked for, with its prices.",
    // Set up on the Rooms screen.
    navigation: "none",
    fields: {
      title: { type: "text", label: "Title" },
      room: { type: "relation", label: "Room", to: "bookings.room", required: true },
      minutes: {
        type: "number",
        label: "Length (minutes)",
        required: true,
        min: 5,
        max: 1_440,
        step: 5,
      },
      price: price(
        "{Term:customers} pay",
        "What someone with a membership pays when their plan does not include it. 0: free. " +
          "Empty: they cannot buy it.",
      ),
      otherPrice: price(
        "Everyone else pays",
        "What someone with no membership pays. 0: free. Empty: they cannot book it.",
      ),
      extraPrice: price(
        "Each extra person",
        "Added for each person after the first. Empty: nothing more for the whole room, and the " +
          "same price again for each place when it is booked by the place.",
      ),
    },
    public: {
      read: LENGTH_READ,
      when: { via: "room", field: "bookable", is: true },
    },
    customerVia: { from: "bookings.roombooking", field: "length", read: LENGTH_READ },
    indexes: [["room", "minutes"]],
  },
  // A length's price at chosen times: cheaper before 2 pm on weekdays, dearer in the evening.
  roomprice: {
    label: "Room price at a time",
    plural: "Room prices at times",
    icon: "circle-dollar-sign",
    titleField: "title",
    titleDefault: { from: ["length"] },
    description:
      "What a length of a room costs when it starts on these days between these times. Where two " +
      "cover the same start, the lower price is charged.",
    navigation: "none",
    fields: {
      title: { type: "text", label: "Title" },
      length: { type: "relation", label: "Length", to: "bookings.roomlength", required: true },
      weekdays: {
        type: "multiSelect",
        label: "Days",
        description: "Empty: every day.",
        options: WEEKDAYS,
      },
      fromMinute: {
        type: "number",
        label: "From",
        format: "timeOfDay",
        required: true,
        min: 0,
        max: 1_439,
        step: 1,
      },
      untilMinute: {
        type: "number",
        label: "Until",
        format: "timeOfDay",
        description:
          "The first start it no longer covers. Before the start: it runs past midnight.",
        required: true,
        min: 0,
        max: 1_440,
        step: 1,
      },
      price: price("{Term:customers} pay", "Empty: the length's own price."),
      otherPrice: price("Everyone else pays", "Empty: the length's own price."),
    },
    // Only with its length, which is read while the room is open to customers.
    public: { read: PRICE_READ, when: { via: "length" } },
    indexes: [["length"]],
  },
  // A room someone has booked for themselves.
  roombooking: {
    label: "Room booking",
    plural: "Room bookings",
    icon: "door-open",
    titleField: "title",
    titleDefault: { from: ["room", "person"] },
    description: "A room one person has for a time: who for, how many, and what paid for it.",
    place: { key: "bookings", order: 34 },
    // Live: the room's day at the desk.
    live: ["room"],
    fields: {
      title: { type: "text", label: "Title" },
      // Required when it is made; not `required`, so erasing the person keeps the booking with
      // them cleared.
      person: { type: "relation", label: "For", to: "person" },
      room: { type: "relation", label: "Room", to: "bookings.room", required: true },
      length: {
        type: "relation",
        label: "Length",
        to: "bookings.roomlength",
        description: "Which of the room's lengths it is. Staff may book any time without one.",
      },
      startsAt: { type: "datetime", label: "Starts at", required: true },
      endsAt: { type: "datetime", label: "Ends at", required: true },
      timezone: {
        type: "timezone",
        label: "Time zone",
        internal: true,
        description: "The time zone its times are read in, set when it is made.",
      },
      people: {
        type: "number",
        label: "People",
        default: 1,
        min: 1,
        max: 1_000,
        step: 1,
      },
      state: {
        type: "select",
        label: "State",
        track: "timeline",
        options: [
          { value: "booked", label: "Booked" },
          { value: "attended", label: "Came" },
          { value: "cancelled", label: "Cancelled" },
          { value: "cancelled_by_us", label: "Cancelled by the {term:business}" },
          { value: "lost", label: "Lost while on hold" },
          { value: "moved", label: "Moved" },
        ],
      },
      holder: {
        type: "text",
        label: "Paid from",
        format: "record",
        refersTo: ["memberships.membership"],
        description: "The membership whose plan included it (its id).",
      },
      roomId: {
        type: "text",
        label: "Room (for plans)",
        readOnly: true,
        internal: true,
        description: "The room, copied by the host: what a plan's rooms are compared with.",
      },
      owes: {
        type: "boolean",
        label: "Not in a plan",
        readOnly: true,
        description: "Booked without a plan that includes it: they pay its price.",
      },
      amount: {
        type: "currency",
        label: "To pay",
        readOnly: true,
        description: "What it cost when it was booked, extra people included.",
      },
      paidAt: {
        type: "datetime",
        label: "Paid on",
        readOnly: true,
        description: "When the desk took the money for it.",
      },
      bookedBy: {
        type: "user",
        label: "Booked by",
        readOnly: true,
        description: "The staff account that booked it.",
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
      movedFrom: {
        type: "relation",
        label: "Moved from",
        to: "bookings.roombooking",
        readOnly: true,
        description: "The booking this one replaced when it was moved to another time.",
      },
      note: { type: "longText", label: "Staff note" },
      cancelledReason: {
        type: "longText",
        label: "Why it was cancelled",
        readOnly: true,
        description: "Read by staff only.",
      },
      // What they said about each thing the room needs, and what it comes to (stage 179).
      ...gearChoiceFields(),
      ...anywayFields(),
    },
    states: {
      field: "state",
      initial: "booked",
      create: { requires: ["person"] },
      moves: [
        // Free for its customer until the room says; then only the business changes it.
        {
          from: "booked",
          to: "cancelled",
          by: ["staff", "customer"],
          final: true,
          customerWindow: {
            until: { at: "startsAt", minutesBefore: { field: "room.changeMinutes" } },
          },
        },
        // Made only by making the new booking (`movedFrom`), in its batch (ADR 0551).
        {
          from: "booked",
          to: "moved",
          by: ["staff", "customer"],
          final: true,
          window: { until: "startsAt" },
          bindsStaff: true,
          customerWindow: {
            until: { at: "startsAt", minutesBefore: { field: "room.changeMinutes" } },
          },
        },
        { from: "booked", to: "cancelled_by_us", by: ["staff", "host"], final: true },
        // Taken by a suspension, and cancelled as the business's if that is taken back (ADR 2401).
        { from: "booked", to: "lost", by: ["host"] },
        { from: "lost", to: "cancelled_by_us", by: ["host"], final: true },
        // They came: the host as they check in, or staff, from when the door opens for it.
        {
          from: "booked",
          to: "attended",
          by: ["staff", "host"],
          window: { from: { at: "startsAt", minutesBefore: 15 } },
          bindsStaff: true,
        },
        { from: "attended", to: "booked", by: ["staff"] },
      ],
    },
    // It holds the room as a class, a one to one and a hire do (ADR 0765): whole, or so many of its
    // places (ADR 2180). The room says when, how long, how far ahead and how often (ADR 2181).
    occupies: {
      thing: "room",
      starts: "startsAt",
      ends: "endsAt",
      live: LIVE,
      after: { field: "room.keepFree" },
      people: { field: "people", most: "most", shared: "byPlace" },
      open: {
        person: "person",
        when: "bookable",
        length: { by: "length", field: "minutes", of: "room" },
        step: "step",
        ahead: "aheadDays",
        inDay: "mostDay",
        inWeek: "mostWeek",
        inRow: "backToBack",
      },
    },
    // A membership whose plan includes the room pays, counted on its own so a sauna never uses up a
    // class (ADR 2182). Else it is owed, at the price the pack's tool works out.
    allowance: {
      spends: {
        person: "person",
        holder: "holder",
        spendIn: ["booked"],
        returnIn: ["cancelled", "cancelled_by_us", "moved"],
        at: "startsAt",
        copy: { roomId: "room.id" },
        local: { zone: "timezone" },
        movedFrom: {
          field: "movedFrom",
          state: "moved",
          fixed: ["startsAt", "endsAt", "room", "length"],
        },
        paidBy: ["memberships.membership"],
        owed: { field: "owes", when: "room.owable" },
        released: "cancelled_by_us",
      },
    },
    // The room's ages (stage 144, ADR 2041), on the day: a parent books it for a child of theirs
    // only when the child is old enough.
    agesOf: {
      person: "person",
      of: "room",
      on: "startsAt",
      zone: "timezone",
      enter: ["booked"],
      anyway: "anywayRules",
    },
    // What the room needs them to bring (stage 179, ADR 2390).
    bringOf: {
      person: "person",
      of: ["room"],
      at: "startsAt",
      ...GEAR_CHOICES,
      enter: ["booked"],
    },
    // On hold, or limited in what they can book, rooms included (stage 146, ADR 2060).
    personRules: {
      person: "person",
      enter: ["booked"],
      at: "startsAt",
      zone: "timezone",
      what: ["room"],
      cancel: "cancelled_by_us",
      lose: "lost",
      again: [
        "person",
        "room",
        "length",
        "startsAt",
        "endsAt",
        "timezone",
        "people",
        "amount",
        "paidAt",
        "owes",
        "madeBy",
        "note",
        "gear",
      ],
      anyway: "anywayRules",
      // It opens the door for the person it is for, once anything to pay is paid, and checking in
      // ticks it: a visit (stage 169, ADRs 2290 and 2291).
      came: { state: "attended", ends: "endsAt", paid: { amount: "amount", at: "paidAt" } },
    },
    customer: {
      field: "person",
      read: [
        "person",
        "room",
        "length",
        "startsAt",
        "endsAt",
        "timezone",
        "people",
        "state",
        "holder",
        "owes",
        "amount",
        "paidAt",
        "gear",
        "gearDue",
        "gearPaid",
      ],
      write: ["room", "length", "startsAt", "endsAt", "people", "state", "holder", "gear"],
      createOnly: ["room", "length", "startsAt", "endsAt", "people", "holder"],
      guardians: { write: true, madeBy: "madeBy" },
    },
    calendarEntry: {
      starts: "startsAt",
      ends: "endsAt",
      title: "room.name",
      live: LIVE,
      zone: "timezone",
      says: {
        attended: "came",
        cancelled: "cancelled",
        cancelled_by_us: "called_off",
        lost: "called_off",
      },
    },
    timelineLinks: ["person"],
    indexes: [
      ["room", "startsAt"],
      ["person", "startsAt"],
      ["state", "startsAt"],
      ["startsAt"],
      ["endsAt"],
    ],
  },
  // A time staff keep a room for something else: cleaning, a party, a repair.
  roomblock: {
    label: "Blocked time",
    plural: "Blocked times",
    icon: "ban",
    titleField: "reason",
    description: "A time a room is kept for something else, so nobody can book it.",
    navigation: "none",
    live: ["room"],
    fields: {
      reason: { type: "text", label: "What for", required: true },
      room: { type: "relation", label: "Room", to: "bookings.room", required: true },
      startsAt: { type: "datetime", label: "Starts at", required: true },
      endsAt: { type: "datetime", label: "Ends at", required: true },
      state: {
        type: "select",
        label: "State",
        options: [
          { value: "on", label: "Blocked" },
          { value: "off", label: "Open again" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "on",
      moves: [{ from: "on", to: "off", by: ["staff"], final: true }],
    },
    occupies: {
      thing: "room",
      starts: "startsAt",
      ends: "endsAt",
      live: ["on"],
      title: "reason",
    },
    indexes: [["room", "startsAt"]],
  },
} as const satisfies Record<string, ObjectSpec>;
