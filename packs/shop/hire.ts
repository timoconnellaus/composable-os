// Things people bring back (stage 185, ADR 2453): belts, harnesses, shoes and lockers. A **hire** is
// what is lent ("Climbing shoes", "Lockers"); a **unit** is one numbered thing ("Locker 12") or a pile
// of several alike ("8 belts"); a **loan** is one of them with one person.
//
// Every rule is the host's: a loan `occupies` its unit, so nothing is lent twice, and `lends` picks a
// free one, says when it is due back and what it costs, charges a kept one each week or month on the
// person's next payment, and stops the day it is given up. A gear answer of "borrow" while booking
// keeps one aside (ADR 2454).
import {
  HIRE_TERMS,
  hireFields,
  loanFields,
  memberPriceField,
  type ObjectSpec,
} from "@composable-os/sdk";

export const HIRE = "shop.hire";
export const UNIT = "shop.hireunit";
export const LOAN = "shop.loan";

/** Lends, takes back and sees what is out: every staff member's, and grantable to a coach. */
export const LEND = "shop:lend";
/** Sets up what is lent, with its numbers and prices. */
export const HIRE_SETUP = "shop:hireSetup";

const STATE_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "retired", label: "Retired" },
];
const COMES_AND_GOES = {
  field: "state",
  initial: "active",
  moves: [
    { from: "active", to: "retired", by: ["staff"] },
    { from: "retired", to: "active", by: ["staff"] },
  ],
} as const;

export const hireObjects = {
  hire: {
    label: "Thing to hire",
    plural: "Things to hire",
    icon: "undo-2",
    titleField: "name",
    description:
      "Something people bring back, such as belts, shoes or lockers: how long it is lent for, " +
      "and what it costs. Set up on its own screen.",
    navigation: "none",
    fields: {
      name: { type: "text", label: "Name", required: true },
      description: { type: "longText", label: "Description" },
      picture: { type: "image", label: "Picture" },
      kind: {
        type: "select",
        label: "What it is",
        required: true,
        default: "gear",
        options: [
          { value: "gear", label: "Gear" },
          { value: "locker", label: "Lockers" },
        ],
        description: "A locker is emptied before the next person has it.",
      },
      ...hireFields(),
      ...memberPriceField(),
      notBack: {
        type: "currency",
        label: "Not brought back",
        min: 0,
        personApproves: true,
        description:
          "What staff can charge when it isn't brought back. Nothing is charged by itself. Empty: nothing.",
      },
      state: { type: "select", label: "State", track: "timeline", options: STATE_OPTIONS },
    },
    states: COMES_AND_GOES,
    public: {
      read: ["name", "description", "picture", "kind"],
      when: [{ field: "state", in: ["active"] }],
    },
    indexes: [["state"]],
  },
  hireunit: {
    label: "Hire number",
    plural: "Hire numbers",
    icon: "hash",
    titleField: "name",
    description: "One numbered thing to hire (Locker 12), or a pile of several alike.",
    navigation: "none",
    fields: {
      name: { type: "text", label: "Name", required: true },
      hire: { type: "relation", label: "Of", to: HIRE, required: true },
      size: { type: "text", label: "Size" },
      location: {
        type: "relation",
        label: "Location",
        to: "location",
        description: "Where it is kept. Empty: anywhere.",
      },
      shared: {
        type: "boolean",
        label: "Several alike",
        description: "Counted, with no numbers on them.",
      },
      most: { type: "number", label: "How many", min: 0, max: 10_000, step: 1 },
      order: { type: "number", label: "Order", min: 0, step: 1, internal: true },
      state: { type: "select", label: "State", track: "timeline", options: STATE_OPTIONS },
    },
    states: COMES_AND_GOES,
    public: {
      read: ["name", "hire", "size"],
      when: [{ field: "state", in: ["active"] }, { via: "hire" }],
    },
    indexes: [["hire", "state"], ["location"]],
  },
  loan: {
    label: "Hire",
    plural: "Hires",
    icon: "undo-2",
    titleField: "name",
    description:
      "One thing somebody has, or will have: since when, when it is due back and what it cost.",
    navigation: "none",
    fields: {
      // The host writes which one it is: "Locker 12".
      name: { type: "text", label: "Name" },
      hire: { type: "relation", label: "What", to: HIRE, required: true },
      unit: { type: "relation", label: "Which one", to: UNIT, required: true },
      person: { type: "relation", label: "Who has it", to: "person", required: true },
      many: { type: "number", label: "How many", readOnly: true, internal: true },
      outAt: { type: "datetime", label: "Out", required: true },
      due: { type: "datetime", label: "Due back", required: true },
      ...loanFields(),
      backAt: { type: "datetime", label: "Given back", readOnly: true },
      charged: {
        type: "currency",
        label: "Charged for not bringing it back",
        readOnly: true,
      },
      toldAt: { type: "datetime", label: "Told it is late", readOnly: true, internal: true },
      state: {
        type: "select",
        label: "State",
        track: "timeline",
        options: [
          { value: "booked", label: "Kept for them" },
          { value: "out", label: "Out" },
          { value: "late", label: "Late" },
          { value: "back", label: "Given back" },
          { value: "cancelled", label: "Not needed" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "out",
      moves: [
        // Kept for a booking: the host's, made with it.
        { from: "out", to: "booked", by: ["host"] },
        { from: "booked", to: "out", by: ["staff"] },
        { from: "booked", to: "cancelled", by: ["staff", "host"], final: true },
        // Somebody gives up their own locker; anything else comes back at the desk (the host's rule).
        { from: ["out", "late"], to: "back", by: ["staff", "customer"] },
        { from: "back", to: "out", by: ["staff"] },
        { from: "out", to: "late", by: ["host"] },
        { from: "late", to: "out", by: ["staff"] },
      ],
      after: [
        { from: "out", to: "late", at: "due", minutesAfter: 60 },
        // Kept for a class and never handed out.
        { from: "booked", to: "cancelled", at: "due" },
      ],
    },
    occupies: {
      thing: "unit",
      starts: "outAt",
      ends: "due",
      live: ["booked", "out", "late"],
      people: { field: "many", most: "most", shared: "shared" },
    },
    lends: {
      of: "hire",
      person: "person",
      each: "each",
      price: "price",
      paidTo: "paidTo",
      source: "source",
      given: "given",
      pooled: "pooled",
      charged: "charged",
      terms: { ...HIRE_TERMS, notBack: "notBack" },
      unit: { of: "hire", live: ["active"], location: "location" },
      // A locker is emptied where it stands. Anything else is in their bag until the desk has it.
      giveUp: { stopped: "stopped", atOnce: { field: "kind", in: ["locker"] } },
      notify: LEND,
      states: { booked: "booked", out: "out", late: "late", back: "back", cancelled: "cancelled" },
    },
    unique: [
      // A numbered thing is out to one person, however late it is.
      { fields: ["unit"], states: ["out", "late"], whenEmpty: "pooled" },
      // One each of what people take themselves.
      { fields: ["hire", "person"], states: ["out", "late"], whenEmpty: "given" },
    ],
    customer: {
      field: "person",
      read: [
        "name",
        "hire",
        "unit",
        "outAt",
        "due",
        "each",
        "price",
        "paidTo",
        "state",
        "backAt",
        "stopped",
      ],
      write: ["hire", "unit", "each", "state", "stopped"],
      createOnly: ["hire", "unit", "each"],
    },
    timelineLinks: ["person"],
    indexes: [["state", "due"], ["person"], ["hire", "state"], ["source"]],
  },
  // "Tell me when it's back" (ADR 2450): the host moves it once there is one to be had.
  wanted: {
    label: "Told when it's back",
    plural: "Told when it's back",
    icon: "bell",
    titleField: "name",
    description: "Somebody who asked to be told when something sold out is back.",
    navigation: "none",
    fields: {
      name: { type: "text", label: "Name", readOnly: true, internal: true },
      person: { type: "relation", label: "Who", to: "person", required: true },
      variant: { type: "relation", label: "What", to: "shop.variant", required: true },
      state: {
        type: "select",
        label: "State",
        options: [
          { value: "waiting", label: "Waiting" },
          { value: "told", label: "Told" },
          { value: "stopped", label: "Stopped" },
        ],
      },
    },
    states: {
      field: "state",
      initial: "waiting",
      moves: [
        { from: "waiting", to: "stopped", by: ["customer", "staff"], final: true },
        { from: "waiting", to: "told", by: ["host"], final: true },
      ],
      after: [{ from: "waiting", to: "told", ifFree: { of: "variant", in: ["active"] } }],
    },
    unique: [{ fields: ["person", "variant"], states: ["waiting"] }],
    customer: {
      field: "person",
      read: ["variant", "state"],
      write: ["variant", "state"],
    },
    indexes: [["variant", "state"], ["person"]],
  },
} as const satisfies Record<string, ObjectSpec>;
