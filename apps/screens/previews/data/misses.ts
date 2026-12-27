// Dummy data of the late cancels and no-shows: one of each outcome the desk reads.
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { type Answers, at, fakeClient, react, TIME_ZONE } from "../../src/fake.ts";

type Missed = BookingsOperations["x.bookings.missed"]["output"];
type Item = Missed["items"][number];
type Miss = NonNullable<Item["miss"]>;

const one = (
  bookingId: string,
  name: string,
  classTitle: string,
  time: string,
  miss: Pick<Miss, "kind" | "outcome"> & Partial<Miss>,
): Item => ({
  bookingId,
  personId: `p_${bookingId}`,
  name,
  classId: `cls_${bookingId}`,
  classTitle,
  startsAt: at(time),
  timeZone: TIME_ZONE,
  miss: { at: at(time), fee: null, credit: null, why: null, reason: null, ...miss },
});

export const missed: Missed = {
  currency: "AUD",
  items: [
    one("b1", "Marcus Webb", "Strength", "06:00", { kind: "no_show", outcome: "fee", fee: 20 }),
    one("b2", "Tara Quinn", "Reformer", "07:00", { kind: "late", outcome: "none", why: "taken" }),
    one("b3", "Leah Ford", "Mobility", "09:30", { kind: "late", outcome: "free" }),
    one("b4", "Dev Anand", "Boxing", "17:30", { kind: "no_show", outcome: "used" }),
    one("b5", "Hana Sato", "Spin", "08:00", {
      kind: "late",
      outcome: "let_off",
      reason: "Train was cancelled",
    }),
  ],
  more: false,
};

export const missHooks = (answers: Answers<BookingsOperations> = {}) =>
  createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
      "x.bookings.missed": missed,
      ...answers,
    }),
  );
