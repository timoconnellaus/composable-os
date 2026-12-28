// Dummy data of what to bring (stage 179): a gym whose Reformer class needs grip socks, with a few
// house rules, and a member who has not said yet.
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { type Answers, fakeClient, react } from "../../src/fake.ts";

type Out<K extends keyof BookingsOperations> = BookingsOperations[K]["output"];

export const reformerNeeds: Out<"x.bookings.whatToBring"> = {
  gear: [
    {
      id: "gear_socks",
      name: "Grip socks",
      must: true,
      ways: [
        { way: "own", price: 0, free: false },
        { way: "borrow", price: 3, free: false },
        { way: "buy", price: 15, free: false },
      ],
      said: null,
      start: "borrow",
      last: true,
    },
    {
      id: "gear_towel",
      name: "Towel",
      must: false,
      ways: [
        { way: "own", price: 0, free: false },
        { way: "borrow", price: 0, free: true },
        { way: "none", price: 0, free: false },
      ],
      said: null,
      start: null,
      last: false,
    },
  ],
  know: ["Arrive 10 minutes early", "Bring water"],
  rules: [{ id: "rule_phones", rule: "Take phone calls outside", more: null }],
  currency: "AUD",
  due: 0,
  paid: null,
};

/** A booking whose socks are waiting at the desk. */
export const socksToBorrow: Out<"x.bookings.whatToBring"> = {
  ...reformerNeeds,
  gear: reformerNeeds.gear.slice(0, 1).map((g) => ({ ...g, said: "borrow", last: false })),
  due: 3,
};

export const houseRules: Out<"x.bookings.houseRules"> = {
  groups: [
    {
      where: null,
      rules: [
        { id: "rule_weights", rule: "Put weights back where they go", more: null },
        {
          id: "rule_wipe",
          rule: "Wipe down what you use",
          more: "Spray and cloths are by the door.",
        },
      ],
    },
    {
      where: "Weights floor",
      rules: [{ id: "rule_chalk", rule: "Keep chalk in the bucket", more: null }],
    },
  ],
};

const setup: Out<"x.bookings.bringSetup"> = {
  rules: [
    {
      id: "rule_weights",
      rule: "Put weights back where they go",
      more: null,
      roomId: null,
      classTypeId: null,
    },
    {
      id: "rule_wipe",
      rule: "Wipe down what you use",
      more: "Spray and cloths are by the door.",
      roomId: null,
      classTypeId: null,
    },
    {
      id: "rule_chalk",
      rule: "Keep chalk in the bucket",
      more: null,
      roomId: "room_floor",
      classTypeId: null,
    },
    {
      id: "rule_phones",
      rule: "Take phone calls outside",
      more: null,
      roomId: null,
      classTypeId: "ct_reformer",
    },
  ],
  gear: [
    {
      id: "gear_socks",
      name: "Grip socks",
      must: true,
      borrow: true,
      borrowPrice: 3,
      start: "none",
      buyId: "var_socks",
      freeWith: [],
      lendId: null,
    },
    {
      id: "gear_towel",
      name: "Towel",
      must: false,
      borrow: true,
      borrowPrice: 2,
      start: "none",
      buyId: null,
      freeWith: ["pln_unlimited"],
      lendId: null,
    },
  ],
  hires: [],
  places: [
    { kind: "classType", id: "ct_bodyweight", name: "Bodyweight", gearIds: [], know: [] },
    {
      kind: "classType",
      id: "ct_reformer",
      name: "Reformer",
      gearIds: ["gear_socks", "gear_towel"],
      know: [
        { text: "Arrive", when: "early", amount: 10, unit: "minutes" },
        { text: "Bring water" },
      ],
    },
    {
      kind: "service",
      id: "svc_float",
      name: "Float",
      gearIds: ["gear_towel"],
      know: [{ text: "No shaving", when: "before", amount: 12, unit: "hours" }],
    },
    { kind: "room", id: "room_floor", name: "Weights floor", gearIds: [], know: [] },
  ],
  products: [{ id: "var_socks", name: "Grip socks, one size", price: 15 }],
  plans: [{ id: "pln_unlimited", name: "Unlimited" }],
  numbers: [
    { name: "free cancel time", words: "4 hours", label: "Free to cancel until" },
    { name: "booking window", words: "7 days", label: "Booking opens" },
  ],
};

/** The hooks over that gym, with some answers changed. */
export const bringHooks = (answers: Answers<BookingsOperations> = {}) =>
  createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
      "x.bookings.whatToBring": reformerNeeds,
      "x.bookings.houseRules": houseRules,
      "x.bookings.bringSetup": setup,
      "settings.get": { baseCurrency: "AUD" },
      ...answers,
    }),
  );
