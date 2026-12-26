// Who has Monday's 18:00 class every week, as the desk reads them (stage 166).
import type { BookingsOperations } from "@composable-os/pack-bookings/client";
import { at, dayAfter } from "../../src/fake.ts";

type Weekly = BookingsOperations["x.bookings.repeatsFor"]["output"]["repeats"][number];

const SLOT = { weekday: 1, minute: 18 * 60 };

const one = (id: string, name: string, daysAgo: number, more: Partial<Weekly> = {}): Weekly => ({
  ...SLOT,
  id,
  personId: `per_${id}`,
  name,
  classType: "ct_hiit",
  title: "HIIT",
  state: "active",
  setAt: at("09:00", dayAfter(-daysAgo)),
  until: null,
  waitlist: true,
  byStaff: false,
  held: null,
  notBooked: null,
  ...more,
});

export const weeklyOnClass: BookingsOperations["x.bookings.repeatsFor"]["output"] = {
  at: SLOT,
  repeats: [
    one("rpt_1", "Priya Nair", 60),
    one("rpt_2", "Sam Okafor", 48, { notBooked: "no_uses_left" }),
    one("rpt_3", "Mei Tan", 31, { byStaff: true }),
    one("rpt_4", "Jonah Reyes", 12, { notBooked: "not_live" }),
  ],
};
