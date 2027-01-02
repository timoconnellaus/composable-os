// Dummy data the Bookings previews share: one studio's Monday.
import type { BookingsOperations } from "@composable-os/pack-bookings/client";
import { at, dayAfter, TIME_ZONE, TODAY } from "../../src/fake.ts";

type Out<K extends keyof BookingsOperations> = BookingsOperations[K]["output"];
type StaffClass = Out<"x.bookings.day">["classes"][number];

/** The stream a sample class is in, by its name; the others are in none. */
const STRENGTH = { id: "str_strength", name: "Strength", colour: "purple", icon: "dumbbell" };
const MOBILITY = { id: "str_mobility", name: "Mobility", colour: "teal", icon: "flower" };
const STREAM_OF: Record<string, StaffClass["stream"]> = {
  "Strength Foundations": STRENGTH,
  "Lunchtime Yoga": MOBILITY,
  "Mobility Flow": MOBILITY,
};

function staffClass(c: Partial<StaffClass> & Pick<StaffClass, "id" | "title">): StaffClass {
  return {
    classType: { id: `ct_${c.id}`, name: c.title },
    stream: STREAM_OF[c.title ?? ""] ?? null,
    startsAt: at("09:00"),
    endsAt: at("10:00"),
    timeZone: TIME_ZONE,
    location: null,
    staffMember: "Sam Rivera",
    staffMemberId: "stf_1",
    room: "Studio 1",
    places: 16,
    booked: 0,
    held: 0,
    available: 16,
    state: "scheduled",
    staffOnly: false,
    needsFirst: false,
    askFirst: false,
    ages: null,
    weekly: true,
    standsInFor: null,
    membersReason: null,
    notes: null,
    wetPlace: null,
    labels: [],
    online: { own: null, mode: "in_person", link: null },
    day: {
      turnUp: false,
      limit: null,
      over: 0,
      unstaffed: false,
      forStaff: 0,
      also: [],
      short: null,
    },
    ...c,
  };
}

export const monday: Out<"x.bookings.day"> = {
  date: TODAY,
  closed: null,
  special: null,
  partly: [],
  classes: [
    staffClass({
      id: "cls_1",
      title: "Morning HIIT",
      ages: "16 and over",
      startsAt: at("06:30"),
      endsAt: at("07:15"),
      booked: 14,
      available: 2,
    }),
    staffClass({
      id: "cls_2",
      title: "Strength Foundations",
      startsAt: at("09:30"),
      endsAt: at("10:30"),
      staffMember: "Alex Chen",
      booked: 8,
      available: 8,
    }),
    staffClass({
      id: "cls_3",
      title: "Lunchtime Yoga",
      startsAt: at("12:15"),
      endsAt: at("13:00"),
      room: "Studio 2",
      staffMember: "Priya Shah",
      places: 20,
      booked: 20,
      available: 0,
    }),
    staffClass({
      id: "cls_4",
      title: "Evening Spin",
      startsAt: at("18:00"),
      endsAt: at("18:45"),
      room: "Bike room",
      booked: 11,
      available: 5,
    }),
  ],
};

/** Who has asked for a place in a class nobody books themselves. */
export const placeAsks: Out<"x.bookings.placeAsks"> = {
  asks: [
    {
      id: "ask_1",
      person: { id: "p_7", name: "Priya Nair" },
      classId: "cls_38",
      title: "Masters Weightlifting",
      startsAt: at("20:15"),
      timeZone: TIME_ZONE,
      places: { status: "available", available: 3 },
      askedAt: at("08:10"),
    },
  ],
};

/** A class with too few people that waits for somebody to decide (stage 173). */
export const smallClasses: Out<"x.bookings.smallClasses"> = {
  classes: [
    {
      id: "cls_5",
      title: "Mobility",
      startsAt: at("11:30"),
      timeZone: TIME_ZONE,
      has: 1,
      needs: 3,
    },
  ],
};

/** Who has a plan and has not been in for a while. */
export const stoppedComing: Out<"x.bookings.stoppedComing"> = {
  days: 10,
  people: [
    {
      personId: "p_8",
      name: "Tara Quinn",
      days: 19,
      since: at("17:30", "2026-02-11"),
      never: false,
      plan: "Unlimited",
    },
    {
      personId: "p_9",
      name: "Jonah Reid",
      days: 11,
      since: at("09:00", "2026-02-19"),
      never: true,
      plan: "Two a week",
    },
  ],
};

/** What a class type or a one to one can need first. */
export const needsLists: Out<"needs.choices"> = {
  lists: [
    {
      of: "levels.level",
      label: "Levels",
      id: "set_belts",
      title: "Belts",
      ordered: true,
      items: ["White belt", "Orange belt", "Yellow belt", "Green belt"].map((title, i) => ({
        id: `lvl_${i + 1}`,
        title,
      })),
    },
    {
      of: "levels.skill",
      label: "Skills",
      id: null,
      title: null,
      ordered: false,
      items: [
        { id: "skl_basics", title: "Barbell Basics" },
        { id: "skl_reformer", title: "Reformer Intro" },
      ],
    },
  ],
};

const person = (id: string, name: string) => ({ id, name });
const PLAIN = { firstTime: false, birthday: false, owes: false, visits: null };

export const hiitRoster: Out<"x.bookings.roster"> = {
  class: monday.classes[0] as StaffClass,
  needs: "Needs Barbell Basics",
  bookings: [
    {
      id: "bk_1",
      person: person("p_1", "Jordan Lee"),
      state: "attended",
      markedAt: at("06:24"),
      markedBy: "Sam Rivera",
      promotedAt: null,
      healthNote: false,
      healthLine: null,
      care: {
        photos: { app: true, ads: true },
        sign: null,
        care: true,
        guestOf: null,
        checkId: false,
      },
      online: false,
      onHold: false,
      adult: null,
      waitlist: null,
      passedOver: null,
      gear: [],
      marks: PLAIN,
      group: null,
      goneAt: null,
      missing: false,
    },
    {
      id: "bk_2",
      person: person("p_2", "Maya Patel"),
      state: "attended",
      markedAt: at("06:26"),
      markedBy: "Sam Rivera",
      promotedAt: null,
      healthNote: true,
      healthLine: "No jumping until 1 May",
      care: {
        photos: { app: true, ads: false },
        sign: null,
        care: true,
        guestOf: null,
        checkId: false,
      },
      online: false,
      onHold: false,
      adult: null,
      waitlist: null,
      passedOver: null,
      gear: [],
      marks: { ...PLAIN, birthday: true },
      group: null,
      goneAt: null,
      missing: false,
    },
    {
      id: "bk_3",
      person: person("p_3", "Chris Okafor"),
      state: "booked",
      markedAt: null,
      markedBy: null,
      promotedAt: null,
      healthNote: false,
      healthLine: null,
      care: {
        photos: { app: true, ads: true },
        sign: "due",
        care: false,
        guestOf: "Priya Nair",
        checkId: true,
      },
      online: false,
      onHold: true,
      adult: null,
      waitlist: null,
      passedOver: null,
      gear: [{ item: "gear_socks", name: "Grip socks", must: true, way: "borrow" }],
      marks: { ...PLAIN, owes: true },
      group: null,
      goneAt: null,
      missing: false,
    },
    {
      id: "bk_4",
      person: person("p_4", "Ella Novak"),
      state: "booked",
      markedAt: null,
      markedBy: null,
      promotedAt: null,
      healthNote: false,
      healthLine: null,
      care: {
        photos: { app: false, ads: false },
        sign: null,
        care: true,
        guestOf: null,
        checkId: false,
      },
      online: false,
      onHold: false,
      adult: null,
      waitlist: null,
      passedOver: null,
      gear: [{ item: "gear_socks", name: "Grip socks", must: true, way: "buy" }],
      marks: { ...PLAIN, firstTime: true },
      group: null,
      goneAt: null,
      missing: true,
    },
    {
      id: "bk_5",
      person: person("p_5", "Tom Becker"),
      state: "no_show",
      markedAt: at("06:40"),
      markedBy: "Sam Rivera",
      promotedAt: null,
      healthNote: false,
      healthLine: null,
      care: {
        photos: { app: null, ads: null },
        sign: null,
        care: true,
        guestOf: null,
        checkId: false,
      },
      online: false,
      onHold: false,
      adult: null,
      waitlist: null,
      passedOver: null,
      gear: [],
      marks: { ...PLAIN, visits: 100 },
      group: null,
      goneAt: null,
      missing: false,
    },
    {
      id: "bk_6",
      person: person("p_6", "Ana Silva"),
      state: "waiting",
      markedAt: null,
      markedBy: null,
      promotedAt: null,
      healthNote: false,
      healthLine: null,
      care: {
        photos: { app: null, ads: null },
        sign: "witness",
        care: false,
        guestOf: null,
        checkId: false,
      },
      online: false,
      onHold: false,
      adult: null,
      waitlist: null,
      passedOver: null,
      gear: [],
      marks: PLAIN,
      group: null,
      goneAt: null,
      missing: false,
    },
    {
      id: "bk_7",
      person: person("p_7", "Dev Anand"),
      state: "given_away",
      markedAt: null,
      markedBy: null,
      promotedAt: null,
      healthNote: false,
      healthLine: null,
      care: {
        photos: { app: null, ads: null },
        sign: null,
        care: true,
        guestOf: null,
        checkId: false,
      },
      online: false,
      onHold: false,
      adult: null,
      waitlist: null,
      passedOver: null,
      gear: [],
      marks: PLAIN,
      group: null,
      goneAt: at("06:25"),
      missing: false,
    },
  ],
  gearLine: "1 to borrow, 1 to buy",
  reader: "usr_amy",
  walkIns: true,
};

// --- The member's week (the timetable, the drop-in) ------------------------------------------------

type MemberClass = Out<"x.bookings.timetable">["classes"][number];

/** A class that asks for no adult and has nothing to tick. */
export const NOTHING_ASKED = { under: null, most: 2, place: false, tick: null };

function memberClass(
  c: Pick<MemberClass, "id" | "title"> & {
    day: number;
    from: string;
    to: string;
    staffMember: string;
    room: string;
    left: number | null;
  } & Partial<Omit<MemberClass, "staffMember" | "room">>,
): MemberClass {
  const date = dayAfter(c.day);
  const startsAt = at(c.from, date);
  return {
    id: c.id,
    title: c.title,
    classType: c.title,
    stream: STREAM_OF[c.title ?? ""] ?? null,
    ages: null,
    adult: NOTHING_ASKED,
    watching: null,
    needs: null,
    askFirst: false,
    turnUp: false,
    asked: null,
    startsAt,
    endsAt: at(c.to, date),
    timeZone: TIME_ZONE,
    location: null,
    room: { id: `rm_${c.room}`, name: c.room },
    staffMember: { id: `co_${c.staffMember}`, name: c.staffMember, photo: null },
    notes: null,
    places:
      c.left === 0
        ? { status: "sold_out", available: 0 }
        : {
            status: c.left !== null && c.left <= 3 ? "low" : "available",
            available: c.left,
            places: 14,
          },
    // A full class has one waiting; the waitlist stops two hours before it starts.
    waitlist: {
      waiting: c.left === 0 ? 1 : 0,
      closesAt: new Date(Date.parse(startsAt) - 2 * 3_600_000).toISOString(),
    },
    // A cancel is free until four hours before.
    cancelBy: new Date(Date.parse(startsAt) - 4 * 3_600_000).toISOString(),
    state: "scheduled",
    running: false,
    cancelled: null,
    standsInFor: null,
    labels: [],
    online: null,
    wetPlace: null,
    ...Object.fromEntries(
      Object.entries(c).filter(([key]) =>
        [
          "state",
          "cancelled",
          "standsInFor",
          "labels",
          "online",
          "notes",
          "wetPlace",
          "needs",
          "askFirst",
          "turnUp",
        ].includes(key),
      ),
    ),
    // Booking opens two days before, at 8:00 am, so the last day's class is not open yet.
    opensAt: c.day > 2 ? at("08:00", dayAfter(c.day - 2)) : null,
  };
}

/** An online class's times: the link opens a quarter of an hour before. */
const onlineFrom = (from: string, to: string, day = 0, only = false) => ({
  only,
  opensAt: new Date(Date.parse(at(from, dayAfter(day))) - 15 * 60_000).toISOString(),
  closesAt: at(to, dayAfter(day)),
});

const label = (name: string) => ({ id: `lbl_${name}`, name });

/** The timetable as the host answers it, for what was asked: these days, this filter. */
export function timetableOf(classes: MemberClass[]) {
  return (input: unknown): Out<"x.bookings.timetable"> => {
    const asked = (input ?? {}) as {
      day?: string;
      days?: number;
      limit?: number;
      classTypes?: string[];
      staffMembers?: string[];
      labels?: string[];
      times?: string[];
      online?: boolean;
    };
    const date = (c: MemberClass) => String(c.startsAt).slice(0, 10);
    const inWindow = classes.filter(
      (c) => !asked.day || (date(c) >= asked.day && date(c) < dayAfter(asked.days ?? 1, asked.day)),
    );
    const part = (c: MemberClass) => {
      const hour = Number(String(c.startsAt).slice(11, 13));
      return hour < 11 ? "morning" : hour < 16 ? "midday" : "evening";
    };
    const any = (wanted: string[] | undefined, has: (string | null | undefined)[]) =>
      !wanted?.length || has.some((one) => Boolean(one && wanted.includes(one)));
    const matching = inWindow.filter(
      (c) =>
        any(asked.classTypes, [c.classType]) &&
        any(asked.staffMembers, [c.staffMember?.id]) &&
        any(
          asked.labels,
          c.labels.map((one) => one.id),
        ) &&
        any(asked.times, [part(c)]) &&
        (!asked.online || c.online !== null),
    );
    const named = (all: ({ id: string; name: string | null } | null)[]) =>
      [
        ...new Map(all.flatMap((one) => (one?.name ? [[one.id, { ...one, name: one.name }]] : []))),
      ].map(([id, one]) => ({ id, name: one.name }));
    const page = matching.slice(0, asked.limit ?? 50);
    return {
      classes: page,
      total: matching.length,
      next: page.length < matching.length ? page.length : null,
      dates: [...new Set(matching.map(date))].map((one) => ({
        date: one,
        classes: matching.filter((c) => date(c) === one).length,
      })),
      choices: {
        classTypes: named(inWindow.map((c) => ({ id: String(c.classType), name: c.title }))),
        staffMembers: named(inWindow.map((c) => c.staffMember)),
        labels: named(inWindow.flatMap((c) => c.labels)),
        online: inWindow.some((c) => c.online !== null),
      },
    };
  };
}

/** The member's day in the mock-up (.kim/mockups/gym/classes, "book"), and the next one. */
export const busyDay: MemberClass[] = [
  memberClass({
    id: "cls_30",
    title: "Kids Gymnastics",
    day: 0,
    from: "16:00",
    to: "16:45",
    staffMember: "Ruth Adeyemi",
    room: "The floor",
    left: 6,
  }),
  memberClass({
    id: "cls_31",
    title: "Strength Foundations",
    day: 0,
    from: "17:30",
    to: "18:30",
    staffMember: "Jonah Reyes",
    room: "The floor",
    left: 4,
    labels: [label("Beginner")],
  }),
  memberClass({
    id: "cls_32",
    title: "Reformer",
    day: 0,
    from: "17:30",
    to: "18:20",
    staffMember: "Sam Okafor",
    standsInFor: { id: "co_mia", name: "Mia Laurent" },
    room: "Studio",
    left: 0,
    labels: [label("Low impact")],
  }),
  memberClass({
    id: "cls_33",
    title: "Mobility Flow",
    day: 0,
    from: "18:30",
    to: "19:30",
    staffMember: "Sam Okafor",
    room: "Studio",
    left: 9,
    labels: [label("Low impact"), label("Silent")],
    online: onlineFrom("18:30", "19:30"),
    notes: "Bring a jumper, we're outside.",
    wetPlace: "The studio",
  }),
  memberClass({
    id: "cls_34",
    title: "Spin",
    day: 0,
    from: "19:30",
    to: "20:15",
    staffMember: "Mia Laurent",
    room: "Bike room",
    left: 12,
    state: "cancelled",
    cancelled: {
      reason: "Mia is away today.",
      next: { id: "cls_36", startsAt: at("17:30", dayAfter(1)), timeZone: TIME_ZONE },
    },
  }),
  memberClass({
    id: "cls_37",
    title: "Barbell Strength",
    day: 0,
    from: "20:00",
    to: "21:00",
    staffMember: "Jonah Reyes",
    room: "The floor",
    left: 5,
    needs: {
      words: "Needs Barbell Basics",
      met: false,
      message: "Barbell Strength needs Barbell Basics first.",
      from: [{ object: "bookings.classtype", id: "ct_basics", title: "Barbell Basics" }],
    },
  }),
  memberClass({
    id: "cls_38",
    title: "Masters Weightlifting",
    day: 0,
    from: "20:15",
    to: "21:15",
    staffMember: "Tess Moran",
    room: "Studio",
    left: 3,
    askFirst: true,
  }),
  memberClass({
    id: "cls_39",
    title: "Open Gym",
    day: 0,
    from: "20:30",
    to: "22:00",
    staffMember: "Ruth Adeyemi",
    room: "The floor",
    left: 30,
    turnUp: true,
  }),
  memberClass({
    id: "cls_35",
    title: "Strength Foundations",
    day: 1,
    from: "06:00",
    to: "07:00",
    staffMember: "Jonah Reyes",
    room: "The floor",
    left: 7,
    labels: [label("Beginner")],
  }),
  memberClass({
    id: "cls_36",
    title: "Spin",
    day: 1,
    from: "17:30",
    to: "18:15",
    staffMember: "Tess Moran",
    room: "Bike room",
    left: 11,
  }),
];

const weekClasses: MemberClass[] = [
  memberClass({
    id: "cls_4",
    title: "Evening Spin",
    day: 0,
    from: "18:00",
    to: "18:45",
    staffMember: "Sam Rivera",
    room: "Bike room",
    left: 5,
  }),
  memberClass({
    id: "cls_5",
    title: "Morning HIIT",
    day: 1,
    from: "06:30",
    to: "07:15",
    staffMember: "Sam Rivera",
    room: "Studio 1",
    left: 2,
  }),
  memberClass({
    id: "cls_6",
    title: "Mobility Flow",
    day: 1,
    from: "12:15",
    to: "13:00",
    staffMember: "Priya Shah",
    room: "Studio 2",
    left: 11,
  }),
  memberClass({
    id: "cls_7",
    title: "Strength Foundations",
    day: 2,
    from: "07:00",
    to: "08:00",
    staffMember: "Alex Chen",
    room: "Studio 1",
    left: 0,
  }),
  memberClass({
    id: "cls_8",
    title: "Boxing Basics",
    day: 2,
    from: "18:30",
    to: "19:30",
    staffMember: "Dani Moreau",
    room: "Studio 1",
    left: 7,
  }),
  memberClass({
    id: "cls_9",
    title: "Lunchtime Yoga",
    day: 3,
    from: "12:15",
    to: "13:00",
    staffMember: "Priya Shah",
    room: "Studio 2",
    left: 9,
  }),
];

export const week: Out<"x.bookings.timetable"> = timetableOf(weekClasses)({});
/** The same week, answering what is asked for: a day, a filter. */
export const weekAsked = timetableOf(weekClasses);

/** Whom the member acts for (`me.family`, which the Bookings blocks read). */
export const family: Out<"me.family"> = {
  self: { personId: "p_10", name: "Rachel Moore" },
  dependants: [{ personId: "p_11", name: "Leo Moore" }],
  guardians: [],
};

export const justMe: Out<"me.family"> = {
  self: { personId: "p_10", name: "Rachel Moore" },
  dependants: [],
  guardians: [],
};

type MyBooking = Out<"x.bookings.mine">["bookings"][number];

function myBooking(id: string, klass: MemberClass): MyBooking {
  return {
    id,
    personId: "p_10",
    state: "booked",
    position: null,
    place: null,
    answerBy: null,
    fromWaitlist: false,
    holderId: "hold_1",
    // Booked a day before, and in time to cancel until an hour before it starts.
    bookedAt: klass.startsAt
      ? new Date(Date.parse(klass.startsAt) - 86_400_000).toISOString()
      : null,
    cancelBy: klass.startsAt
      ? new Date(Date.parse(klass.startsAt) - 3_600_000).toISOString()
      : null,
    freeMinutes: null,
    freeEnded: null,
    cannotCancel: false,
    changeBy: klass.startsAt
      ? new Date(Date.parse(klass.startsAt) - 3_600_000).toISOString()
      : null,
    dropInOrderId: null,
    classId: klass.id,
    title: klass.title,
    startsAt: klass.startsAt,
    endsAt: klass.endsAt,
    timeZone: klass.timeZone,
    location: klass.location,
    classState: "scheduled",
    staffMember: klass.staffMember?.name ?? null,
    room: klass.room?.name ?? null,
    stream: klass.stream,
    cancelledReason: null,
    standsInFor: null,
    online: null,
    adult: null,
    withChild: false,
    asked: NOTHING_ASKED,
  };
}

export const myWeek: Out<"x.bookings.mine"> = {
  bookings: [
    myBooking("bk_20", week.classes[1] as MemberClass),
    myBooking("bk_21", week.classes[4] as MemberClass),
  ],
  placeAlerts: [],
};

// --- The front desk ---------------------------------------------------------------------------------

export const deskDay: Out<"x.bookings.day"> = {
  date: TODAY,
  closed: null,
  special: null,
  partly: [],
  classes: [
    { ...(monday.classes[0] as StaffClass), state: "done" },
    ...monday.classes.slice(1, 3),
    staffClass({
      id: "cls_10",
      title: "Personal Training",
      startsAt: at("15:00"),
      endsAt: at("16:00"),
      staffMember: "Alex Chen",
      places: 1,
      booked: 1,
      available: 0,
      staffOnly: true,
      weekly: true,
    }),
    ...monday.classes.slice(3),
  ],
};

export const foundPeople: Out<"x.bookings.findPeople"> = {
  people: [
    { id: "p_20", name: "Hannah Brooks", email: "hannah.brooks@example.com" },
    { id: "p_21", name: "Hannah Lindqvist", email: "h.lindqvist@example.com" },
  ],
};

/** A class type with nothing of its own to say online or in labels. */
const HERE_ONLY = {
  labels: [] as string[],
  online: "in_person" as const,
  onlineLink: null,
  offWebsite: false,
  adultUnder: null,
};

/** The gym's streams with the classes in them, as the timetable's Classes view reads them. */
export const streams: Out<"x.bookings.streams"> = {
  labels: [label("Beginner"), label("Low impact"), label("Women only"), label("Silent")],
  streams: [
    {
      id: "str_strength",
      name: "Strength",
      colour: "purple",
      icon: "dumbbell",
      classes: [
        {
          id: "ct_squat",
          name: "Squat and hinge",
          ...HERE_ONLY,
          ages: { from: 16, to: null, in: "years" },
          times: [
            {
              id: "ser_1",
              weekdays: ["tue", "fri"],
              time: "06:00",
              length: 60,
              room: "The floor",
              roomId: "rm_floor",
              places: 14,
              until: null,
            },
          ],
        },
      ],
    },
    {
      id: "str_mobility",
      name: "Mobility",
      colour: "teal",
      icon: "flower",
      classes: [
        {
          id: "ct_hips",
          name: "Morning Mobility",
          ...HERE_ONLY,
          labels: [label("Beginner").id, label("Low impact").id],
          online: "also",
          onlineLink: "https://video.example.com/mobility",
          ages: null,
          times: [
            {
              id: "ser_2",
              weekdays: ["mon"],
              time: "09:30",
              length: 60,
              room: "Studio",
              roomId: "rm_studio",
              places: 14,
              until: null,
            },
          ],
        },
        {
          id: "ct_shoulders",
          name: "Shoulders and spine",
          ...HERE_ONLY,
          ages: null,
          times: [
            {
              id: "ser_3",
              weekdays: ["wed"],
              time: "09:30",
              length: 60,
              room: "Studio",
              roomId: "rm_studio",
              places: 14,
              until: null,
            },
          ],
        },
      ],
    },
    {
      id: "str_handstands",
      name: "Handstands",
      colour: "orange",
      icon: "person",
      classes: [
        {
          id: "ct_balance",
          name: "Balance",
          ...HERE_ONLY,
          ages: null,
          times: [
            {
              id: "ser_4",
              weekdays: ["mon", "wed"],
              time: "17:30",
              length: 60,
              room: "Rig end",
              roomId: "rm_rig",
              places: 10,
              until: null,
            },
            {
              id: "ser_5",
              weekdays: ["sat"],
              time: "08:00",
              length: 90,
              room: "Rig end",
              roomId: "rm_rig",
              places: 10,
              until: null,
            },
          ],
        },
        { id: "ct_press", name: "Press", ...HERE_ONLY, ages: null, times: [] },
      ],
    },
  ],
  unstreamed: [
    {
      id: "ct_open",
      name: "Open gym",
      ...HERE_ONLY,
      ages: null,
      times: [
        {
          id: "ser_6",
          weekdays: ["sat"],
          time: "09:00",
          length: 120,
          room: "The floor",
          roomId: "rm_floor",
          places: 20,
          until: null,
        },
      ],
    },
  ],
  rooms: [
    { id: "rm_floor", name: "The floor" },
    { id: "rm_rig", name: "Rig end" },
    { id: "rm_studio", name: "Studio" },
  ],
};
