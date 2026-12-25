import type { OpeningNow } from "@composable-os/client";

// The made-up gym's hours on the previews' day (a Monday, 9:30 am in London): open day and night,
// someone on until noon and again from 3:30 pm.
const EVERY_DAY = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const WEEKDAYS = EVERY_DAY.slice(0, 5);
const room = { object: "bookings.room", label: "Room", plural: "Rooms" };
const usual = { as: "usual" as const, hours: [] };

export const hoursNow: OpeningNow = {
  location: { id: "loc_1", name: "Kestrel Lane", timezone: "Europe/London" },
  at: "2026-03-02T09:30:00.000Z",
  today: {
    date: "2026-03-02",
    name: null,
    open: [{ from: "00:00", to: "00:00" }],
    staffed: [
      { from: "06:00", to: "12:00" },
      { from: "15:30", to: "19:30" },
    ],
  },
  open: { now: true, changesAt: null, always: true },
  staffed: { now: true, changesAt: "2026-03-02T12:00:00.000Z", always: false },
  week: {
    open: [{ days: EVERY_DAY, from: "00:00", to: "00:00" }],
    staffed: [
      { days: WEEKDAYS, from: "06:00", to: "12:00" },
      { days: WEEKDAYS, from: "15:30", to: "19:30" },
      { days: ["sat"], from: "08:00", to: "12:00" },
    ],
  },
  things: [
    {
      ...room,
      id: "rec_floor",
      name: "Weights floor",
      as: "business",
      own: null,
      now: true,
      changesAt: null,
      why: null,
    },
    {
      ...room,
      id: "rec_boxing",
      name: "Boxing area",
      as: "staffed",
      own: null,
      now: true,
      changesAt: "2026-03-02T12:00:00.000Z",
      why: null,
    },
    {
      ...room,
      id: "rec_creche",
      name: "Creche",
      as: "own",
      own: [{ days: EVERY_DAY.slice(0, 6), from: "08:45", to: "09:15" }],
      now: false,
      changesAt: "2026-03-03T08:45:00.000Z",
      why: "closed",
    },
  ],
  comingUp: [
    {
      date: "2026-04-03",
      until: "2026-04-03",
      name: "Good Friday",
      open: usual,
      staffed: { as: "closed", hours: [] },
      classes: false,
    },
    {
      date: "2026-04-06",
      until: "2026-04-06",
      name: "Easter Monday",
      open: usual,
      staffed: { as: "hours", hours: [{ from: "10:00", to: "16:00" }] },
      classes: true,
    },
  ],
};
