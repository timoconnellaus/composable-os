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
import { attendanceSteps, waitlistSteps, weeklySteps } from "./attendance.ts";
import { bringSteps } from "./bring.ts";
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
import { careSteps } from "./care.ts";
import { communitySteps } from "./community.ts";
import { doorSteps } from "./door.ts";
import { familySteps } from "./family.ts";
import { firstWeeksSteps } from "./first-weeks.ts";
import { gradingSteps } from "./grading.ts";
import { guestSteps } from "./guests.ts";
import { healthSteps } from "./health.ts";
import { hireSteps, loanSteps } from "./hire.ts";
import { levelSteps } from "./levels.ts";
import { homeSteps, locationSteps } from "./locations.ts";
import { holdSteps, memberSteps, members, warningSteps } from "./members.ts";
import { needSteps } from "./needs.ts";
import { offerSteps } from "./offers.ts";
import { passSteps } from "./passes.ts";
import { paymentSteps, planSteps } from "./payments.ts";
import { rewardSteps } from "./rewards.ts";
import { roomSteps } from "./rooms.ts";
import { calledOff, plannedClasses, thisWeekSteps, timetableSteps } from "./timetable.ts";
import { courseSteps, trainingSteps } from "./training.ts";

function steps(o: DemoOptions): DemoStep[] {
  const r = random(o.seed);
  const people = members(r);
  const planned = plannedClasses(o, 21);
  // Nobody is booked on the class that was called off, so nobody is emailed about it.
  const off = calledOff(planned);
  const classes = planned.filter((c) => c !== off);
  const before = [
    ...locationSteps(o),
    ...timetableSteps(o),
    ...memberSteps(o, r, people),
    ...homeSteps(people),
    ...thisWeekSteps(planned),
  ];
  const attendance = attendanceSteps(r, people, classes);
  return [
    ...before,
    // Before anybody is booked ahead, which their plan pays for.
    ...planSteps(people),
    ...attendance,
    ...waitlistSteps(people, classes),
    ...weeklySteps(people, classes),
    ...holdSteps(o, people),
    ...doorSteps(o, people),
    ...agedSteps(o),
    ...trainingSteps(o, r, people),
    ...courseSteps(o, people),
    ...eventSteps(o),
    ...shopSteps(o),
    ...hireSteps(o),
    ...loanSteps(people),
    ...teamSteps(o, r),
    ...equipmentSteps(o),
    ...websiteSteps(o),
    ...communitySteps(o, people),
    ...formAnswerSteps(o, r, people),
    ...todaySteps(o, r, people),
    ...appointmentSteps(o, r, people),
    ...bringSteps(classes, attendance),
    ...familySteps(o, classes),
    ...careSteps(o, people),
    ...roomSteps(o, random(o.seed + 2), people),
    ...guestSteps(),
    ...levelSteps(o),
    ...gradingSteps(o),
    ...healthSteps(),
    ...needSteps(o, people),
    ...duplicateSteps(o),
    ...waitingSteps(),
    ...paymentSteps(o, random(o.seed + 1), people),
    ...warningSteps(o, people),
    ...offerSteps(o),
    ...passSteps(o),
    ...firstWeeksSteps(o),
    ...rewardSteps(),
  ];
}

export const gym: DemoDataset = {
  key: "gym",
  label: "Demo gym",
  summary:
    "200 members with memberships and passes at two locations, a weekly timetable of 12 kinds of " +
    "class with six months of attendance and two weeks booked ahead, a parent with two children, children " +
    "working through their belts with a grading day coming up, what members said about photos and whom to call, a class that needs Barbell Basics first and one that is asked " +
    "for, programs and test results, courses, an event, a shop, gear and lockers to hire, " +
    "the team's roster, equipment, procedures, a form and tasks, offers with a price for " +
    "students, day passes, a challenge half way through, a reward for bringing a friend, perks nearby; and memberships, orders and " +
    "tickets paid through a pretend payment provider when no real one is connected.",
  gaps: [
    "There is no waiver: the words are yours to write, in Settings, Waivers and photos.",
    "Nobody has brought a guest yet: bring one from Who's in now to see it.",
    "Nobody has joined through a member's link yet, and nobody has reached a milestone: only visits from now on count towards one.",
    "The Inbox is empty: it fills from email the business receives.",
    "Community shows the gym's own posts: members' posts are off until you turn them on, and only a member can write one.",
    "Nobody has a body scan or a goal: scans are off until you turn them on, and both are private to a member and their own coach, who are the only ones who can add one.",
    "Weekly updates asks three clients and has no answers yet: only a member can send one.",
  ],
  paidGap:
    "Memberships, Tickets, Orders to send, Payments and Recurring payments are empty: this business has a real payment provider connected, and the demo pays for nothing for real. Members hold class packs given at the desk instead, and pay for other classes at the desk.",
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
    // Stopped first, so that nothing more is booked while the demo is cleared.
    "bookings.repeat": [{ field: "state", from: ["active", "asking"], to: "ended" }],
    // Its event stops asking for the grading's invitation first, which would keep the grading.
    "levels.grading": [
      {
        field: "state",
        from: ["on"],
        call: { op: "x.levels.setGrading", input: { eventId: "$values.event", setId: null } },
      },
    ],
    // Given back first, so that nothing on hire is left with somebody who is cleared.
    "shop.loan": [
      { field: "state", from: ["out", "late"], to: "back" },
      { field: "state", from: ["booked"], to: "cancelled" },
    ],
    "bookings.makeup": [
      {
        field: "state",
        from: ["ready"],
        call: {
          op: "x.bookings.makeUpTakeOff",
          input: { makeUpId: "$id", reason: "Demo data cleared" },
        },
      },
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
