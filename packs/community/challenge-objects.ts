// Challenges (stage 184, ADRs 2440 to 2442): "30 classes in 8 weeks". Three objects:
//
//   - a challenge: what counts, how many, from when to when, who may join and what they get;
//   - an entry: one person's place in one. Nothing on it says how they are doing: the host counts
//     that each time it is asked (`tally`), from what other packs say someone did (`counted`);
//   - a log: a number someone put in themselves, or a correction by staff.
//
// The rules are the host's: ages and who it is for at every way in (`agesOf`), one place each
// (`unique`), what is paid (`sellable`), who is on a board (`tally.board`). Every field but the
// state is `readOnly`, so the tools in challenge-tools.ts and challenge-staff.ts are the only way in.
import {
  AGES,
  ageFields,
  anywayFields,
  type FieldSpec,
  type ObjectSpec,
  WHO_CAN_FIELDS,
  whoFields,
  whoPlansField,
} from "@composable-os/sdk";
import { CHALLENGE, COUNTS, GROUP, LOG_MOST, PRIZES, UNITS } from "./names.ts";

/** A shared set of fields, written only by this pack's tools: a person approves an AI's save whole. */
const byTool = <T extends Record<string, FieldSpec>>(fields: T): T =>
  Object.fromEntries(
    Object.entries(fields).map(([name, field]) => {
      const {
        personApproves: _asked,
        byLocation: _where,
        ...rest
      } = field as FieldSpec & {
        personApproves?: boolean;
        byLocation?: boolean;
      };
      return [name, { ...rest, readOnly: true }];
    }),
  ) as unknown as T;

/** What a signed-in person reads of a challenge that is on. */
const SHOWN = [
  "name",
  "about",
  "picture",
  "counts",
  "unit",
  "target",
  "from",
  "until",
  "joinUntil",
  "price",
  "otherPrice",
  "board",
  "boardShows",
  "prize",
  "prizeCredit",
  "prizeText",
  "shoutOut",
  "group",
] as const;

export const CHALLENGE_OBJECTS = {
  challenge: {
    label: "Challenge",
    plural: "Challenges",
    icon: "trophy",
    titleField: "name",
    description:
      "Something people do so many of by a day: 30 classes in 8 weeks. What counts, who can " +
      "join, what it costs and what they get.",
    fields: {
      name: { type: "text", label: "Name", readOnly: true },
      about: {
        type: "longText",
        label: "About",
        readOnly: true,
        description: "Shown on its page, under the name.",
      },
      picture: { type: "image", label: "Picture", readOnly: true },
      counts: {
        type: "select",
        label: "What counts",
        default: "classes",
        readOnly: true,
        // Every business reads the record's own labels, one without Programs too, so this one says
        // no gym's word. The form does ("Their own workouts"), where Programs offers it.
        options: COUNTS.map((one) =>
          one.value === "workouts" ? { ...one, label: "Their own sessions" } : { ...one },
        ),
      },
      unit: {
        type: "select",
        label: "What they log",
        readOnly: true,
        description: "For a number they log.",
        options: UNITS.map((one) => ({ ...one })),
      },
      target: {
        type: "number",
        label: "How many",
        readOnly: true,
        min: 1,
        max: 10_000_000,
        description: "Empty: as many as they can.",
      },
      from: { type: "date", label: "From", readOnly: true },
      until: { type: "date", label: "Last day", readOnly: true },
      joinUntil: {
        type: "date",
        label: "Join until",
        readOnly: true,
        description: "Empty: until its last day. What they did before they joined counts too.",
      },
      price: {
        type: "currency",
        label: "Price for people on a plan",
        readOnly: true,
        min: 0,
        description: "Empty: free.",
      },
      otherPrice: {
        type: "currency",
        label: "Price for everybody else",
        readOnly: true,
        min: 0,
        description: "Empty: the same as for people on a plan.",
      },
      board: {
        type: "boolean",
        label: "Board",
        default: true,
        readOnly: true,
        description: "Shows only people who said yes to boards. Nobody under 18 is on it.",
      },
      boardShows: {
        type: "select",
        label: "The board shows",
        default: "places",
        readOnly: true,
        options: [
          { value: "places", label: "Who's ahead" },
          { value: "bands", label: "Bands, such as 20 or more" },
        ],
      },
      prize: {
        type: "select",
        label: "Finish it and get",
        default: "none",
        readOnly: true,
        options: PRIZES.map((one) => ({ ...one })),
      },
      prizeCredit: { type: "currency", label: "Credit", readOnly: true, min: 0 },
      prizeText: {
        type: "text",
        label: "What it is",
        readOnly: true,
        description: "What you hand over, or what the draw is for.",
      },
      shoutOut: {
        type: "boolean",
        label: "Shout-out at the end",
        readOnly: true,
        description: "A post on Home naming whoever made it and said yes to shout-outs.",
      },
      shoutedAt: { type: "datetime", label: "Shout-out posted", readOnly: true },
      group: {
        type: "relation",
        label: "Its group",
        to: GROUP,
        readOnly: true,
        description: "Whoever joins is added to it.",
      },
      ...byTool(ageFields()),
      ...byTool(whoFields()),
      state: {
        type: "select",
        label: "State",
        options: [
          { value: "draft", label: "Draft", color: "gray" },
          { value: "on", label: "On Home", color: "green" },
          { value: "off", label: "Called off", color: "red" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "draft",
      moves: [
        { from: "draft", to: "on", by: ["staff"] },
        { from: ["draft", "on"], to: "off", by: ["staff"], final: true },
      ],
    },
    ages: AGES,
    whoCan: WHO_CAN_FIELDS,
    signedIn: { read: SHOWN, when: { field: "state", in: ["on"] } },
    indexes: [["state"], ["until"]],
  },
  entry: {
    label: "Challenge place",
    plural: "Challenge places",
    icon: "user-check",
    titleField: "state",
    description:
      "One person's place in one challenge. How they are doing is counted when it is asked for.",
    fields: {
      challenge: {
        type: "relation",
        label: "Challenge",
        to: CHALLENGE,
        readOnly: true,
      },
      person: { type: "relation", label: "Person", to: "person", readOnly: true },
      state: {
        type: "select",
        label: "State",
        track: "timeline",
        options: [
          { value: "pending", label: "Paying", color: "orange" },
          { value: "in", label: "In it", color: "green" },
          { value: "left", label: "Left", color: "gray" },
          { value: "removed", label: "Taken out", color: "gray" },
          { value: "expired", label: "Not paid in time", color: "gray" },
        ],
      },
      price: {
        type: "currency",
        label: "Price",
        readOnly: true,
        description: "What it cost when they joined. Empty: free, or paid for at the desk.",
      },
      paidOrder: { type: "text", label: "Order", format: "order", readOnly: true },
      paidAt: { type: "datetime", label: "Paid on", readOnly: true },
      prizeAt: { type: "datetime", label: "Prize given", readOnly: true },
      prizeBy: { type: "user", label: "Prize given by", readOnly: true },
      ...anywayFields(),
    },
    states: {
      field: "state",
      initial: "in",
      create: { in: { pending: ["host"] }, requires: ["person", "challenge"] },
      moves: [
        { from: "pending", to: "in", by: ["host"] },
        { from: "pending", to: "expired", by: ["host"], final: true },
        { from: "in", to: "left", by: ["staff", "customer"] },
        // Back in: they paid the first time, and what they did still counts.
        { from: "left", to: "in", by: ["staff", "customer"] },
        { from: "pending", to: "removed", by: ["host"], final: true },
        { from: ["in", "left"], to: "removed", by: ["staff", "host"], final: true },
      ],
      // Called off: everybody is out of it, and whoever paid is owed their money back.
      follows: { relation: "challenge", when: { off: "removed" }, from: ["pending", "in", "left"] },
    },
    unique: [{ fields: ["challenge", "person"], states: ["pending", "in", "left"] }],
    sellable: {
      price: "price",
      usedIn: "in_person",
      moves: {
        held: "pending",
        paid: "in",
        expired: "expired",
        refund: ["removed"],
        tool: { price: true, sets: ["challenge"] },
        title: "challenge.name",
        order: "paidOrder",
        paidAt: "paidAt",
      },
      finance: {
        category: { key: "challenges", label: "Challenges" },
        earned: "at_date",
        at: "challenge.until",
      },
    },
    // Its ages and who it is for, asked of whoever joins, free or paid, whoever puts them in.
    agesOf: {
      person: "person",
      of: "challenge",
      enter: ["pending", "in"],
      who: true,
      anyway: "anywayRules",
    },
    tally: {
      of: "challenge",
      in: { field: "state", in: ["in"] },
      from: "from",
      until: "until",
      by: "counts",
      ways: {
        classes: { counted: "class", among: "classTypes" },
        visits: { visits: true },
        workouts: { counted: "workout" },
        log: { added: true },
        test: { counted: "result", among: "test", must: true },
      },
      target: "target",
      added: { object: "log", of: "challenge", amount: "amount", date: "date" },
      board: { on: "board", bands: { field: "boardShows", in: ["bands"] } },
    },
    customer: {
      field: "person",
      read: ["challenge", "state", "price", "paidOrder", "prizeAt", "createdAt"],
      write: [],
    },
    timelineLinks: ["person"],
    indexes: [["challenge", "state"], ["person"]],
  },
  log: {
    label: "Challenge number",
    plural: "Challenge numbers",
    icon: "plus-circle",
    titleField: "note",
    description:
      "A number someone put in towards a challenge, or one staff added or took off to put a " +
      "count right.",
    fields: {
      challenge: {
        type: "relation",
        label: "Challenge",
        to: CHALLENGE,
        readOnly: true,
      },
      person: { type: "relation", label: "Person", to: "person", readOnly: true },
      amount: {
        type: "number",
        label: "How many",
        readOnly: true,
        min: -LOG_MOST,
        max: LOG_MOST,
      },
      date: { type: "date", label: "Day", readOnly: true },
      note: { type: "text", label: "Note", readOnly: true },
      byStaff: {
        type: "boolean",
        label: "Put right by staff",
        readOnly: true,
        description: "Added or taken off by someone on your team. The person can't delete it.",
      },
    },
    customer: {
      field: "person",
      read: ["challenge", "amount", "date", "note", "byStaff", "createdAt"],
      write: [],
      delete: true,
    },
    indexes: [["challenge", "person"], ["person"]],
  },
} as const satisfies Record<string, ObjectSpec>;

/** What another pack adds to a challenge, each on while that pack is (ADR 1130). */
const shown = { readOnly: true, readWith: ["signedIn"] } as const;
export const CLASS_FIELDS = {
  challenge: {
    classTypes: {
      type: "relation",
      label: "Only these classes",
      to: "bookings.classtype",
      many: true,
      description: "Empty: any class.",
      ...shown,
    },
  },
} as const satisfies Record<string, Record<string, FieldSpec>>;
export const PROGRAM_FIELDS = {
  challenge: {
    test: {
      type: "relation",
      label: "The test",
      to: "programs.test",
      description: "For a result in a test: the best one in its days counts.",
      ...shown,
    },
    program: {
      type: "relation",
      label: "A program with it",
      to: "programs.program",
      description: "Whoever joins is given it.",
      ...shown,
    },
  },
  entry: {
    programFrom: {
      type: "date",
      label: "Program from",
      readOnly: true,
      description: "The day the challenge's program starts for them, once they were given it.",
    },
  },
} as const satisfies Record<string, Record<string, FieldSpec>>;
export const PLAN_FIELDS = {
  challenge: byTool(whoPlansField("memberships.plan")),
} as const satisfies Record<string, Record<string, FieldSpec>>;
