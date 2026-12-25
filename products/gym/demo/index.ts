// The demo gym (dataset `gym`): a movement gym's worth of fictional records, made through the
// host's operations so it looks lived-in on the day it is loaded. It becomes the gym product's
// demo when products are named (stage 81).
import {
  type DemoDataset,
  type DemoOptions,
  type DemoStep,
  random,
} from "@composable-os/demo-data";
import { agedSteps } from "./ages.ts";
import { attendanceSteps, waitlistSteps } from "./attendance.ts";
import {
  appointmentSteps,
  duplicateSteps,
  equipmentSteps,
  eventSteps,
  formAnswerSteps,
  shopSteps,
  teamSteps,
  todaySteps,
  waitingSteps,
  websiteSteps,
} from "./business.ts";
import { doorSteps } from "./door.ts";
import { familySteps } from "./family.ts";
import { holdSteps, memberSteps, members } from "./members.ts";
import { offerSteps } from "./offers.ts";
import { paymentSteps } from "./payments.ts";
import { plannedClasses, timetableSteps } from "./timetable.ts";
import { courseSteps, trainingSteps } from "./training.ts";

function steps(o: DemoOptions): DemoStep[] {
  const r = random(o.seed);
  const people = members(r);
  const classes = plannedClasses(o, 21);
  return [
    ...timetableSteps(o),
    ...memberSteps(o, r, people),
    ...attendanceSteps(r, people, classes),
    ...waitlistSteps(people, classes),
    ...holdSteps(o, people),
    ...doorSteps(o, people),
    ...agedSteps(o),
    ...trainingSteps(o, r, people),
    ...courseSteps(o, people),
    ...eventSteps(o),
    ...shopSteps(o),
    ...teamSteps(o, r),
    ...equipmentSteps(o),
    ...websiteSteps(o),
    ...formAnswerSteps(o, r, people),
    ...todaySteps(o, r, people),
    ...appointmentSteps(o, r, people),
    ...familySteps(o, classes),
    ...duplicateSteps(o),
    ...waitingSteps(),
    ...paymentSteps(random(o.seed + 1), people),
    ...offerSteps(o),
  ];
}

export const gym: DemoDataset = {
  key: "gym",
  label: "Demo gym",
  summary:
    "About 180 members with memberships and passes, a weekly timetable with eight weeks of " +
    "classes and attendance and two weeks booked ahead, a parent with two children, programs, courses, an event, a shop, " +
    "the team's roster, equipment, procedures, a form and tasks, and offers with a price for students; and memberships, orders and " +
    "tickets paid through a pretend payment provider when no real one is connected.",
  gaps: ["The Inbox is empty: it fills from email the business receives."],
  paidGap:
    "Members → Memberships, Events → Tickets, Shop → To send, and Payments → Orders and Recurring payments are empty: this business has a real payment provider connected, and the demo pays for nothing for real. Members hold class packs given at the desk instead, and pay for other classes at the desk.",
  release: {
    // An offer on sale goes in the Trash once it has ended.
    "offers.discount": [
      {
        field: "state",
        from: ["active", "paused"],
        call: { op: "x.offers.endDiscount", input: { discountId: "$id" } },
      },
    ],
    // `cancel` is the pack's request (ADR 0503): in time or late by the host's clock. A plain
    // `cancelled` is refused once the late window has begun, so a demo booked for tomorrow could
    // not be cleared.
    "bookings.booking": [
      { field: "state", from: ["booked"], to: "cancel" },
      { field: "state", from: ["waiting"], to: "left" },
    ],
    "bookings.appointment": [{ field: "state", from: ["booked"], to: "cancel" }],
    "memberships.pass": [
      {
        field: "status",
        from: ["active"],
        call: {
          op: "x.memberships.voidPass",
          input: { passId: "$id", reason: "Demo data cleared" },
        },
      },
    ],
  },
  steps,
};
