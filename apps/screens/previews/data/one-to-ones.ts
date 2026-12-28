// Dummy data the one to one previews share: a gym's four one to ones, their free times over the
// next days, a member with a 10 pack and two children, and a coach's Monday.
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { type Answers, at, dayAfter, fakeClient, react, TIME_ZONE, TODAY } from "../../src/fake.ts";
import { needsLists } from "./bookings.ts";

type Out<K extends keyof BookingsOperations> = BookingsOperations[K]["output"];
type Service = Out<"x.bookings.oneToOnes">["services"][number];
type Mine = Out<"x.bookings.myOneToOnes">["oneToOnes"][number];
type Session = Out<"x.bookings.coachOneToOnes">["sessions"][number];

const PRIYA = "per_priya";
const LEO = "per_leo";

export const familyOfThree: Out<"me.family"> = {
  self: { personId: PRIYA, name: "Priya Nair" },
  dependants: [
    { personId: LEO, name: "Leo" },
    { personId: "per_ava", name: "Ava" },
  ],
  guardians: [],
};

const service = (s: Partial<Service> & Pick<Service, "id" | "title" | "lengths">): Service => ({
  description: null,
  photo: null,
  video: false,
  membersOnly: false,
  payThere: true,
  needs: null,
  forTwo: "no",
  split: false,
  ...s,
});

export const offered: Out<"x.bookings.oneToOnes"> = {
  currency: "AUD",
  services: [
    service({
      id: "svc_boxing",
      title: "Boxing lesson",
      lengths: [{ id: null, minutes: 30, price: 50, usual: null, uses: 1, each: 50 }],
    }),
    service({
      id: "svc_check",
      title: "Movement check",
      lengths: [{ id: null, minutes: 45, price: 70, usual: null, uses: 1, each: 70 }],
      video: true,
    }),
    service({
      id: "svc_pt",
      title: "Personal training",
      description: "Bring shoes for lifting and a towel.",
      forTwo: "may",
      split: true,
      lengths: [
        { id: null, minutes: 30, price: 50, usual: null, uses: 1, each: 35 },
        { id: "len_45", minutes: 45, price: 70, usual: null, uses: 1, each: 45 },
        { id: "len_60", minutes: 60, price: 85, usual: null, uses: 2, each: 85 },
      ],
    }),
  ],
};

const staffMembers: Out<"x.bookings.oneToOneTimes">["staffMembers"] = [
  { id: "stf_kai", name: "Kai Mercer", photo: null, extra: 0, direct: false, yours: false },
  { id: "stf_rosa", name: "Rosa Delgado", photo: null, extra: 10, direct: false, yours: false },
  { id: "stf_tess", name: "Tess Walker", photo: null, extra: 0, direct: false, yours: true },
];

const slot = (date: string, time: string, minutes: number, who: string[]) => ({
  startsAt: at(time, date),
  endsAt: new Date(Date.parse(at(time, date)) + minutes * 60_000).toISOString(),
  staffMemberIds: who.map((w) => `stf_${w}`),
});

/** Free times: tomorrow, the day after and the end of the week; nothing on the days between. */
export const freeTimes = (
  input: BookingsOperations["x.bookings.oneToOneTimes"]["input"],
): Out<"x.bookings.oneToOneTimes"> => {
  const minutes = input.lengthId === "len_60" ? 60 : input.lengthId === "len_45" ? 45 : 30;
  const days: [number, [string, string[]][]][] = [
    [
      1,
      [
        ["06:30", ["tess", "kai"]],
        ["09:15", ["kai"]],
        ["12:00", ["tess", "rosa"]],
        ["17:30", ["tess"]],
      ],
    ],
    [
      2,
      [
        ["06:30", ["tess"]],
        ["07:30", ["kai", "rosa"]],
        ["10:45", ["tess"]],
        ["16:00", ["rosa"]],
        ["18:15", ["tess", "kai"]],
      ],
    ],
    [5, [["08:00", ["tess", "kai", "rosa"]]]],
  ];
  return {
    timeZone: TIME_ZONE,
    staffMembers,
    days: days
      .map(([after, times]) => ({
        date: dayAfter(after),
        times: times
          .map(([time, who]) => slot(dayAfter(after), time, minutes, who))
          .filter((t) => !input.staffMemberId || t.staffMemberIds.includes(input.staffMemberId)),
      }))
      .filter((d) => d.times.length > 0),
  };
};

const HOUR = 3_600_000;
const hoursBefore = (starts: number, hours: number) =>
  new Date(starts - hours * HOUR).toISOString();

/** Free until a day before, then half, then all of it from 4 hours before: from now on. */
const steps = (starts: number, minutes: number) =>
  [
    { from: null, cost: "free" as const, charge: null },
    { from: hoursBefore(starts, 24), cost: "part" as const, charge: minutes === 45 ? 35 : 25 },
    { from: hoursBefore(starts, 4), cost: "uses" as const, charge: null },
  ].filter((_, i, all) => {
    const next = all[i + 1]?.from;
    return !next || Date.parse(next) > Date.now();
  });

export const check = (
  input: BookingsOperations["x.bookings.oneToOneCheck"]["input"],
): Out<"x.bookings.oneToOneCheck"> => {
  const long = input.lengthId === "len_60";
  const minutes = long ? 60 : input.lengthId === "len_45" ? 45 : 30;
  const who = staffMembers.find((s) => s.id === input.staffMemberId) ?? staffMembers[2];
  const starts = Date.parse(input.startsAt);
  return {
    result: "check",
    startsAt: input.startsAt,
    endsAt: new Date(starts + minutes * 60_000).toISOString(),
    timeZone: TIME_ZONE,
    staffMember: who ?? null,
    location: null,
    uses: long ? 2 : 1,
    // Ava holds nothing: only paying at the gym is left for her.
    holders:
      input.personId === "per_ava"
        ? []
        : [{ id: "pas_10", title: "10 pack", left: 6, after: long ? 4 : 5 }],
    cannot: [],
    there: { amount: (long ? 85 : minutes === 45 ? 70 : 50) + (who?.extra ?? 0) },
    // By card in the app: the same price.
    now: { amount: (long ? 85 : minutes === 45 ? 70 : 50) + (who?.extra ?? 0) },
    // What the second pays when they come.
    second: input.two ? (minutes === 45 ? 45 : 35) : null,
    currency: "AUD",
    // Free until a day before; tomorrow's early ones are too close already.
    freeUntil: starts - 24 * HOUR > Date.now() ? hoursBefore(starts, 24) : null,
    cancel: { holder: steps(starts, minutes), alone: steps(starts, minutes) },
  };
};

export const booking = (
  input: BookingsOperations["x.bookings.bookOneToOne"]["input"],
): Out<"x.bookings.bookOneToOne"> => {
  const told = check(input);
  return {
    result: "booked",
    appointmentId: "apt_new",
    staffMember: { id: input.staffMemberId ?? "stf_tess", name: "Tess Walker" },
    startsAt: input.startsAt,
    endsAt: told.result === "check" ? told.endsAt : input.startsAt,
    timeZone: TIME_ZONE,
    uses: 1,
    owes: null,
    message: "Booked with Tess Walker.",
  };
};

const mine = (one: Partial<Mine> & Pick<Mine, "id" | "startsAt" | "endsAt">): Mine => ({
  personId: PRIYA,
  state: "booked",
  serviceId: "svc_pt",
  lengthId: "len_45",
  title: "Personal training",
  minutes: 45,
  timeZone: TIME_ZONE,
  staffMember: { id: "stf_kai", name: "Kai Mercer", photo: null },
  room: "Gym floor",
  location: null,
  uses: 1,
  owes: null,
  direct: false,
  second: null,
  weekly: null,
  cover: null,
  freeUntil: null,
  moveUntil: null,
  video: false,
  videoLink: null,
  linkFrom: null,
  paid: null,
  orderId: null,
  ...one,
});

export const comingUp: Out<"x.bookings.myOneToOnes"> = {
  currency: "AUD",
  oneToOnes: [
    // Tomorrow at 7, paid by card: too late to cancel for free, and it can still be moved.
    mine({
      id: "apt_late",
      startsAt: at("07:00", dayAfter(1)),
      endsAt: at("07:45", dayAfter(1)),
      uses: null,
      paid: 70,
      orderId: "ord_late",
      moveUntil: at("03:00", dayAfter(1)),
    }),
    // Kai is away: Tess has this week's of the time kept every week.
    mine({
      id: "apt_cover",
      startsAt: at("06:30", dayAfter(3)),
      endsAt: at("07:15", dayAfter(3)),
      staffMember: { id: "stf_tess", name: "Tess Walker", photo: null },
      weekly: "wkt_priya",
      cover: { kind: "stand_in", away: "Kai Mercer" },
      freeUntil: at("06:30", dayAfter(2)),
      moveUntil: at("06:30", dayAfter(2)),
    }),
    mine({
      id: "apt_leo",
      personId: LEO,
      startsAt: at("16:00", dayAfter(5)),
      endsAt: at("16:45", dayAfter(5)),
      staffMember: { id: "stf_rosa", name: "Rosa Delgado", photo: null },
      freeUntil: at("16:00", dayAfter(4)),
      moveUntil: at("16:00", dayAfter(4)),
      uses: null,
      owes: 45,
      second: { name: "Sam", owes: 45 },
    }),
  ],
};

export const cancelling = (
  input: BookingsOperations["x.bookings.cancelOneToOne"]["input"],
): Out<"x.bookings.cancelOneToOne"> => {
  const late = input.appointmentId === "apt_late";
  return {
    result: input.confirm ? "cancelled" : "preview",
    late,
    now: late
      ? { cost: "part", charge: 35, back: 35, backTo: "card", on: "kept" }
      : { cost: "free", charge: null, back: null, backTo: null, on: null },
    uses: late ? null : 1,
    paid: late ? 70 : null,
    owes: null,
    freeUntil: late ? at("07:00") : at("16:00", dayAfter(4)),
    moveUntil: late ? at("03:00", dayAfter(1)) : at("16:00", dayAfter(4)),
    currency: "AUD",
    message: `${input.confirm ? "Cancelled. " : ""}${late ? "You get $35 back, not $70." : "You get the session back."}`,
  };
};

// --- A coach's day ---------------------------------------------------------------------------------

const session = (s: Partial<Session> & Pick<Session, "id" | "startsAt" | "endsAt">): Session => ({
  minutes: 60,
  state: "booked",
  title: "Personal training",
  client: { id: PRIYA, name: "Priya Nair" },
  room: "Gym floor",
  video: false,
  second: null,
  weekly: false,
  ...s,
});

export const coachDay: Out<"x.bookings.coachOneToOnes"> = {
  date: TODAY,
  timeZone: TIME_ZONE,
  profile: true,
  sessions: [
    session({
      id: "apt_tom",
      startsAt: at("06:30"),
      endsAt: at("07:15"),
      minutes: 45,
      state: "attended",
      client: { id: "per_tom", name: "Tom Whitfield" },
    }),
    session({ id: "apt_priya", startsAt: at("08:30"), endsAt: at("09:30") }),
    session({
      id: "apt_june",
      startsAt: at("12:00"),
      endsAt: at("12:30"),
      minutes: 30,
      title: "Movement check",
      client: { id: "per_june", name: "June Papadopoulos-Henderson" },
      video: true,
      room: null,
    }),
  ],
};

export const coachSession = (
  input: BookingsOperations["x.bookings.coachOneToOne"]["input"],
): Out<"x.bookings.coachOneToOne"> => ({
  result: "found",
  session:
    coachDay.sessions.find((s) => s.id === input.appointmentId) ??
    session({
      id: input.appointmentId,
      startsAt: at("08:30"),
      endsAt: at("09:30"),
    }),
  timeZone: TIME_ZONE,
  note: "Left knee is still sore after Thursday.",
  pays: {
    title: "10 pack",
    left: 6,
    until: dayAfter(59),
    there: false,
    paid: false,
    direct: false,
  },
  last: at("08:30", dayAfter(-7)),
  nextWeek: at("08:30", dayAfter(7)),
  mayHold: true,
});

/** The times kept every week: a member's own, or the ones a coach keeps. */
export const weeklyTimes: Out<"x.bookings.coachWeeklyTimes"> = {
  times: [
    {
      id: "wkt_priya",
      person: { id: PRIYA, name: "Priya Nair" },
      service: "Personal training",
      staffMember: { id: "stf_kai", name: "Kai Mercer" },
      weekday: 4,
      minute: 6 * 60 + 30,
      minutes: 45,
      from: dayAfter(-21),
      until: null,
      keepPaused: false,
      holding: true,
      missed: [{ date: dayAfter(10), reason: "away" }],
    },
  ],
};

export const coachReviews: Out<"x.bookings.coachReviews"> = {
  reviews: [
    {
      id: "rev_june",
      person: { id: "per_june", name: "June Papadopoulos-Henderson" },
      service: "Movement check",
      weekOf: dayAfter(-7),
      overdue: true,
    },
    {
      id: "rev_tom",
      person: { id: "per_tom", name: "Tom Whitfield" },
      service: "Movement check",
      weekOf: dayAfter(7),
      overdue: false,
    },
  ],
};

// --- Whose coach is whose ----------------------------------------------------------------------------

export const myCoach: Out<"x.bookings.myCoach"> = {
  people: [
    {
      personId: PRIYA,
      name: "Priya Nair",
      coach: { id: "stf_tess", name: "Tess Walker" },
      asks: [],
      reviews: [
        {
          serviceId: "svc_check",
          service: "Movement check",
          weekOf: dayAfter(14),
          bookedFor: null,
        },
      ],
    },
  ],
};

export const coachAsks: Out<"x.bookings.coachAsks"> = {
  asks: [
    {
      id: "ask_june",
      kind: "different",
      staffMember: null,
      person: { id: "per_june", name: "June Papadopoulos-Henderson" },
      now: { id: "stf_kai", name: "Kai Mercer" },
      startsAt: at("12:00", dayAfter(2)),
      timeZone: TIME_ZONE,
      askedAt: at("08:10"),
    },
    {
      id: "ask_tom",
      kind: "mine",
      staffMember: { id: "stf_tess", name: "Tess Walker" },
      person: { id: "per_tom", name: "Tom Whitfield" },
      now: null,
      startsAt: null,
      timeZone: TIME_ZONE,
      askedAt: at("07:40"),
    },
  ],
  hidden: 0,
};

export const personCoach: Out<"x.bookings.personCoach"> = {
  coach: { id: "stf_tess", name: "Tess Walker" },
  choices: [
    { id: "stf_kai", name: "Kai Mercer" },
    { id: "stf_rosa", name: "Rosa Delgado" },
    { id: "stf_tess", name: "Tess Walker" },
  ],
};

// --- Covering a coach --------------------------------------------------------------------------------

export const coverNeeded: Out<"x.bookings.coverNeeded"> = {
  timeOff: true,
  staffMembers: [
    { id: "stf_kai", name: "Kai Mercer", bookings: 3, from: dayAfter(1), to: dayAfter(6) },
  ],
};

export const coverBookings: Out<"x.bookings.coverBookings"> = {
  staffMember: { id: "stf_kai", name: "Kai Mercer" },
  bookings: [
    {
      id: "apt_c1",
      startsAt: at("07:00", dayAfter(1)),
      endsAt: at("07:45", dayAfter(1)),
      timeZone: TIME_ZONE,
      service: "Personal training",
      person: { id: PRIYA, name: "Priya Nair" },
      free: [
        { id: "stf_tess", name: "Tess Walker", extra: 0 },
        { id: "stf_rosa", name: "Rosa Delgado", extra: 10 },
      ],
      asked: false,
    },
    {
      id: "apt_c2",
      startsAt: at("12:00", dayAfter(2)),
      endsAt: at("12:45", dayAfter(2)),
      timeZone: TIME_ZONE,
      service: "Movement check",
      person: { id: "per_june", name: "June Papadopoulos-Henderson" },
      free: [],
      asked: false,
    },
    {
      id: "apt_c3",
      startsAt: at("17:30", dayAfter(4)),
      endsAt: at("18:00", dayAfter(4)),
      timeZone: TIME_ZONE,
      service: "Boxing lesson",
      person: { id: "per_tom", name: "Tom Whitfield" },
      free: [{ id: "stf_rosa", name: "Rosa Delgado", extra: 10 }],
      asked: true,
    },
  ],
  more: false,
};

// --- The set-up screen -------------------------------------------------------------------------------

export const setup: Out<"x.bookings.oneToOneSetup"> = {
  services: [
    {
      id: "svc_pt",
      title: "Personal training",
      description: "Bring shoes for lifting and a towel.",
      online: true,
      offered: true,
      lengths: [
        { id: null, minutes: 45, price: 70, memberPrice: null, uses: 1, each: 45 },
        { id: "len_60", minutes: 60, price: 85, memberPrice: null, uses: 2, each: null },
      ],
      staff: [
        { staffMemberId: "stf_tess", extra: 0 },
        { staffMemberId: "stf_rosa", extra: 10 },
      ],
      roomIds: [],
      gapAfter: 0,
      opensDays: null,
      closesMinutes: null,
      lateMinutes: null,
      whoBooks: "members_visitors",
      payThere: true,
      video: false,
      videoLink: null,
      cancel: {
        at: null,
        days: null,
        costs: "share",
        share: 50,
        amount: null,
        steps: [{ minutes: 240, at: null, days: null, costs: "uses", share: null, amount: null }],
        moveMinutes: null,
      },
      freeOnUs: true,
      forTwo: "may",
      pairSplit: true,
      coachWeekly: true,
      reviewWeeks: null,
      reviewPlans: [],
      needs: null,
    },
    {
      id: "svc_massage",
      title: "Massage",
      description: null,
      online: false,
      offered: true,
      lengths: [{ id: null, minutes: 60, price: 110, memberPrice: null, uses: 1, each: null }],
      staff: [],
      roomIds: ["rm_quiet"],
      gapAfter: 15,
      opensDays: null,
      closesMinutes: null,
      lateMinutes: null,
      whoBooks: "members_visitors",
      payThere: true,
      video: false,
      videoLink: null,
      cancel: {
        at: null,
        days: null,
        costs: "uses",
        share: null,
        amount: null,
        steps: [],
        moveMinutes: null,
      },
      freeOnUs: false,
      forTwo: "no",
      pairSplit: false,
      coachWeekly: true,
      reviewWeeks: null,
      reviewPlans: [],
      needs: null,
    },
  ],
  staffMembers: [
    { id: "stf_ben", name: "Ben Achterberg", account: false, hours: false, direct: false },
    { id: "stf_kai", name: "Kai Mercer", account: true, hours: true, direct: false },
    { id: "stf_rosa", name: "Rosa Delgado", account: true, hours: false, direct: false },
    { id: "stf_tess", name: "Tess Walker", account: true, hours: true, direct: false },
  ],
  plans: [
    { id: "pln_unlimited", name: "Unlimited" },
    { id: "pln_coached", name: "Coached" },
  ],
  rooms: [
    { id: "rm_floor", name: "Gym floor" },
    { id: "rm_quiet", name: "Quiet room" },
  ],
  defaults: { opensDays: 28, closesMinutes: 720, lateMinutes: 1440 },
};

const stopped = (input: { weeklyId: string }) => ({
  result: "stopped" as const,
  weeklyId: input.weeklyId,
  message: "Stopped.",
});

export const oneToOneAnswers: Answers<BookingsOperations> = {
  "me.family": familyOfThree,
  "x.bookings.oneToOnes": offered,
  "x.bookings.oneToOneTimes": freeTimes,
  "x.bookings.oneToOneCheck": check,
  "x.bookings.whatToBring": {
    gear: [],
    know: ["Arrive 10 minutes early", "Bring water and a towel"],
    rules: [],
    currency: "AUD",
    due: 0,
    paid: null,
  },
  "x.bookings.bookOneToOne": booking,
  "x.bookings.myOneToOnes": ({ appointmentId }) => ({
    ...comingUp,
    oneToOnes: comingUp.oneToOnes.filter((o) => !appointmentId || o.id === appointmentId),
  }),
  "x.bookings.cancelOneToOne": cancelling,
  "x.bookings.moveOneToOne": (input) => ({
    result: "booked",
    appointmentId: "apt_moved",
    fromAppointmentId: input.appointmentId,
    staffMember: { id: "stf_kai", name: "Kai Mercer" },
    startsAt: input.startsAt,
    endsAt: input.startsAt,
    timeZone: TIME_ZONE,
    uses: 1,
    owes: null,
    message: "Moved.",
  }),
  "x.bookings.coachOneToOnes": coachDay,
  "x.bookings.coachOneToOne": coachSession,
  "x.bookings.coachMark": (input) => ({ result: input.mark, appointmentId: input.appointmentId }),
  "x.bookings.coachTimes": () => ({
    result: "times",
    timeZone: TIME_ZONE,
    days: freeTimes({ serviceId: "svc_pt", staffMemberId: "stf_tess" }).days,
  }),
  "x.bookings.coachBookNext": (input) => ({
    result: "booked",
    appointmentId: "apt_next",
    staffMember: { id: "stf_tess", name: "Tess Walker" },
    startsAt: input.startsAt,
    endsAt: input.startsAt,
    timeZone: TIME_ZONE,
    uses: 1,
    owes: null,
    message: "Priya Nair is booked.",
  }),
  "x.bookings.myWeeklyTimes": weeklyTimes,
  "x.bookings.stopWeeklyTime": stopped,
  "x.bookings.coachWeeklyTimes": weeklyTimes,
  "x.bookings.coachStopWeekly": stopped,
  "x.bookings.coachHoldWeekly": {
    result: "held",
    weeklyId: "wkt_new",
    booked: 4,
    missed: [],
    message: "Kept every week.",
  },
  "x.bookings.weeklyTimesFor": weeklyTimes,
  "x.bookings.weeklyTimeStop": stopped,
  "x.bookings.coachReviews": coachReviews,
  "x.bookings.coaches": {
    coaches: staffMembers.map(({ id, name }) => ({ id, name: name ?? "", photo: null })),
  },
  "x.bookings.myCoach": myCoach,
  "x.bookings.askAboutCoach": {
    result: "asked",
    askId: "ask_new",
    message: "Asked. The gym will be in touch.",
  },
  "x.bookings.takeBackCoachAsk": (input) => ({ result: "withdrawn", askId: input.askId }),
  "x.bookings.coachAsks": coachAsks,
  "x.bookings.answerCoachAsk": (input) => ({
    result: "answered",
    askId: input.askId,
    message: "Answered. Tell them when you next speak: no message is sent.",
  }),
  "x.bookings.personCoach": personCoach,
  "x.bookings.personCoachSave": (input) => ({ result: "saved", personId: input.personId }),
  "x.bookings.coverNeeded": coverNeeded,
  "x.bookings.coverBookings": coverBookings,
  "x.bookings.coverSave": (input) => ({
    covered: input.bookings.length,
    asked: 0,
    left: [],
    message: `${input.bookings.length} bookings covered. Everyone has been told.`,
  }),
  "x.bookings.oneToOneSetup": setup,
  "needs.choices": needsLists,
  "x.bookings.oneToOneSave": (input) => ({
    result: "saved",
    serviceId: input.serviceId ?? "svc_new",
    online: input.online,
    lengthIds: input.lengths.map((l, i) => (i ? (l.id ?? `len_new_${i}`) : null)),
  }),
  "settings.get": { baseCurrency: "AUD" },
};

/** The hooks over that gym, with some answers changed. */
export const oneToOneHooks = (answers: Answers<BookingsOperations> = {}) =>
  createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, { ...oneToOneAnswers, ...answers }),
  );
