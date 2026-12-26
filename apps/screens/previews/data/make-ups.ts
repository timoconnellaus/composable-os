// Dummy data of the make-up previews (stage 182): Priya has two, and Leo one of his own.
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { type Answers, at, dayAfter, fakeClient, react } from "../../src/fake.ts";
import { busyDay } from "./bookings.ts";

type Out<K extends keyof BookingsOperations> = BookingsOperations[K]["output"];
type One = Out<"x.bookings.makeUps">["people"][number]["makeUps"][number];

const strength = { id: "ct_strength", name: "Strength" };
const mobility = { id: "ct_mobility", name: "Mobility" };
const junior = { id: "ct_junior", name: "Junior climbing" };

const one = (id: string, more: Partial<One> = {}): One => ({
  id,
  until: at("23:59", "2026-04-30"),
  lastDay: "2026-04-30",
  withinHours: null,
  classTypes: [strength],
  missed: { title: "Strength", startsAt: at("18:00", dayAfter(-4)) },
  ...more,
});

export const makeUps: Out<"x.bookings.makeUps"> = {
  people: [
    {
      personId: "per_priya",
      name: "Priya Nair",
      self: true,
      makeUps: [
        one("mku_1", {
          until: at("23:59", "2026-03-31"),
          lastDay: "2026-03-31",
          classTypes: [strength, mobility],
          missed: { title: "Strength", startsAt: at("18:00", dayAfter(-12)) },
        }),
        one("mku_2"),
      ],
    },
    {
      personId: "per_leo",
      name: "Leo",
      self: false,
      makeUps: [
        one("mku_3", {
          classTypes: [junior],
          withinHours: 24,
          missed: { title: "Junior climbing", startsAt: at("16:00", dayAfter(-3)) },
        }),
      ],
    },
  ],
};

export const makeUpClasses: Out<"x.bookings.makeUpClasses"> = {
  classes: busyDay
    .filter((c) => c.places.status !== "sold_out" && c.state === "scheduled" && !c.running)
    .slice(0, 5)
    .map((c, i) => ({ ...c, takesFrom: i > 2 ? at("18:00", dayAfter(1)) : null })),
};

export const makeUpsFor: Out<"x.bookings.makeUpsFor"> = {
  on: true,
  makeUps: [
    ...(makeUps.people[0]?.makeUps ?? []).map((m) => ({ ...m, reason: null })),
    {
      ...one("mku_4", { missed: null, until: null, lastDay: null, classTypes: [mobility] }),
      reason: "Class ran short (Tess Walker)",
    },
  ],
  classTypes: [
    { ...junior, has: true },
    { ...mobility, has: false },
    { ...strength, has: true },
  ],
};

export const payWith: Out<"x.bookings.payWith"> = {
  options: [
    { id: "mku_1", title: "Make-up class", left: 1, until: at("23:59", "2026-03-31") },
    { id: "pas_ten", title: "10 visits", left: 6, until: at("22:59", "2026-06-02") },
  ],
};

/** The hooks of a make-up screen, answering from here unless a test gives its own. */
export const makeUpHooks = (answers: Answers<BookingsOperations> = {}) =>
  createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
      "x.bookings.makeUps": makeUps,
      "x.bookings.makeUpClasses": makeUpClasses,
      "x.bookings.makeUpsFor": makeUpsFor,
      "x.bookings.payWith": payWith,
      "x.bookings.book": ({ classId, holderId }) => ({
        result: "booked",
        bookingId: "bkg_new",
        classId,
        holderId: holderId ?? null,
        message: "Booked.",
      }),
      "x.bookings.makeUpGive": { makeUpId: "mku_new", until: null },
      "x.bookings.makeUpTakeOff": ({ makeUpId }) => ({ makeUpId }),
      ...answers,
    }),
  );
