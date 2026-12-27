// A made-up family's calendar: Priya's own class and one to one, an event ticket, and what her
// children Leo and Ava are booked into. On the preview's day (a Monday) and around it.
import {
  CALENDAR_HOOKS_CALL,
  type CalendarAnswer,
  type CalendarEntry,
  type CalendarOperations,
  createCalendarHooks,
} from "@composable-os/client";
import type { BookingsOperations, MyBooking } from "@composable-os/pack-bookings/client";
import { at, dayAfter, fakeClient, react, TIME_ZONE } from "../../src/fake.ts";
import { NOTHING_ASKED } from "./bookings.ts";

const LEO = { id: "per_leo", self: false, name: "Leo" };
const AVA = { id: "per_ava", self: false, name: "Ava" };

const klass = (
  id: string,
  title: string,
  day: string,
  from: string,
  to: string,
  over: Partial<CalendarEntry> = {},
): CalendarEntry => ({
  kind: "bookings.booking",
  label: "Booking",
  id,
  title,
  startsAt: at(from, day),
  endsAt: at(to, day),
  timeZone: TIME_ZONE,
  place: "Main floor",
  who: "Jonah Reyes",
  person: { id: "per_priya", self: true, name: null },
  state: "booked",
  section: "bookings.mine",
  ...over,
});

const ENTRIES: CalendarEntry[] = [
  klass("bk_past_1", "Strength", dayAfter(-14), "18:30", "19:30", { state: "came" }),
  klass("bk_past_2", "Junior Movers", dayAfter(-9), "09:00", "09:45", {
    state: "missed",
    person: LEO,
    place: "Studio 1",
    who: "Mei Tan",
  }),
  klass("bk_past_3", "Mobility", dayAfter(-6), "19:00", "19:45", { state: "cancelled" }),
  klass("bk_strength", "Strength", dayAfter(0), "18:30", "19:30"),
  klass("apt_1", "Personal training", dayAfter(3), "07:00", "08:00", {
    kind: "bookings.appointment",
    label: "Appointment",
    // Bookings has no section of the account for a one to one.
    section: null,
    place: "Studio 2",
    who: "Alex Chen",
  }),
  klass("bk_junior", "Junior Movers", dayAfter(5), "09:00", "09:45", {
    person: LEO,
    place: "Studio 1",
    who: "Mei Tan",
  }),
  klass("bk_tumbling", "Tumbling", dayAfter(5), "10:00", "10:45", {
    person: AVA,
    with: { self: true, name: "Priya" },
    state: "waiting",
    place: "Studio 1",
    who: "Mei Tan",
  }),
  klass("tkt_1", "Handstand workshop", dayAfter(12), "13:00", "15:00", {
    kind: "ticketing.ticket",
    label: "Ticket",
    who: null,
    section: "ticketing.tickets",
  }),
  klass("bk_mobility", "Mobility", dayAfter(14), "19:00", "19:45"),
];

const answer = (entries: CalendarEntry[]): CalendarAnswer => ({
  entries,
  more: false,
  children: [
    { id: LEO.id, name: LEO.name },
    { id: AVA.id, name: AVA.name },
  ],
  timeZone: TIME_ZONE,
});

/** The host's answer for the days asked for. */
export const familyCalendar = ({
  from,
  until,
}: CalendarOperations["me.calendar"]["input"]): CalendarAnswer =>
  answer(
    ENTRIES.filter((e) => e.startsAt.slice(0, 10) >= from && e.startsAt.slice(0, 10) <= until),
  );

/** Someone with nothing booked. */
export const emptyCalendar = (): CalendarAnswer => ({ ...answer([]), children: [] });

/** The calendar's hooks for a family with a link their phone's calendar already follows. */
export const calendarHooks = () =>
  createCalendarHooks(
    react,
    fakeClient<CalendarOperations>(CALENDAR_HOOKS_CALL, {
      "me.calendar": familyCalendar,
      "me.calendarFeed.status": { active: true, createdAt: at("09:00", dayAfter(-20)) },
    }),
  );

/** The same family's class bookings, as the Bookings pack reads them for one person. */
export const familyBookings = ({
  personId,
}: BookingsOperations["x.bookings.mine"]["input"]): BookingsOperations["x.bookings.mine"]["output"] => ({
  bookings: ENTRIES.filter(
    (e) =>
      e.kind === "bookings.booking" &&
      ["booked", "waiting"].includes(e.state) &&
      e.person.id === (personId ?? "per_priya"),
  ).map(
    (e): MyBooking => ({
      id: e.id,
      personId: e.person.id,
      state: e.state,
      position: e.state === "waiting" ? 2 : null,
      place: null,
      answerBy: null,
      fromWaitlist: false,
      freeMinutes: null,
      holderId: "mem_1",
      bookedAt: at("12:00", dayAfter(-3)),
      // Free to cancel until an hour before.
      cancelBy:
        e.state === "booked" ? new Date(Date.parse(e.startsAt) - 3_600_000).toISOString() : null,
      freeEnded: null,
      cannotCancel: false,
      changeBy:
        e.state === "booked" ? new Date(Date.parse(e.startsAt) - 3_600_000).toISOString() : null,
      dropInOrderId: null,
      classId: `cls_${e.id}`,
      title: e.title,
      startsAt: e.startsAt,
      endsAt: e.endsAt,
      timeZone: e.timeZone,
      classState: "scheduled",
      staffMember: e.who,
      room: e.place,
      location: null,
      stream: null,
      cancelledReason: null,
      standsInFor: null,
      online: null,
      // Ava is under 8, so Priya stays with her.
      adult: e.with ? { personId: "per_priya", name: "Priya Nair" } : null,
      withChild: false,
      asked: { ...NOTHING_ASKED, under: e.with ? 8 : null },
    }),
  ),
  placeAlerts: [],
});

/** Priya has Strength every Monday: today's is booked, and the next two book themselves. */
export const familyRepeats = (): BookingsOperations["x.bookings.repeats"]["output"] => ({
  repeats: [
    {
      id: "rpt_strength",
      personId: "per_priya",
      state: "active",
      classType: "ct_strength",
      title: "Strength",
      weekday: 1,
      minute: 18 * 60 + 30,
      timeZone: TIME_ZONE,
      until: null,
      waitlist: true,
      newTime: null,
      notBooked: null,
      held: 1,
      weeks: [0, 7, 14].map((ahead) => ({
        date: dayAfter(ahead),
        classId: ahead ? `cls_strength_${ahead}` : "cls_bk_strength",
        startsAt: at("18:30", dayAfter(ahead)),
        endsAt: at("19:30", dayAfter(ahead)),
        staffMember: "Jonah Reyes",
        room: "Main floor",
        location: null,
        bookingId: ahead ? null : "bk_strength",
        state: ahead ? ("opens" as const) : ("booked" as const),
        opensAt: ahead ? at("08:00", dayAfter(ahead - 5)) : null,
      })),
    },
  ],
});
