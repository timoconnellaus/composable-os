// Dummy data the room previews share: a gym's five rooms, four of them open to its members, their
// free times over the next days, a member on a plan that includes the sauna, and the sauna's day.
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { type Answers, at, dayAfter, fakeClient, react, TIME_ZONE, TODAY } from "../../src/fake.ts";
import { needsLists } from "./bookings.ts";
import { familyOfThree } from "./one-to-ones.ts";

type Out<K extends keyof BookingsOperations> = BookingsOperations[K]["output"];
type In<K extends keyof BookingsOperations> = BookingsOperations[K]["input"];
type Room = Out<"x.bookings.rooms">["rooms"][number];
type Time = Out<"x.bookings.roomTimes">["days"][number]["times"][number];
type Mine = Out<"x.bookings.myRooms">["rooms"][number];
type SetUp = Out<"x.bookings.roomSetup">["rooms"][number];
type Item = Out<"x.bookings.roomDay">["rooms"][number]["items"][number];

const MINUTE = 60_000;
const later = (iso: string, minutes: number) =>
  new Date(Date.parse(iso) + minutes * MINUTE).toISOString();

const room = (r: Partial<Room> & Pick<Room, "id" | "name">): Room => ({
  about: null,
  location: null,
  photo: null,
  byPlace: false,
  most: 4,
  ages: { from: null, to: null, in: "years" },
  lengths: [
    { id: `${r.id}_30`, minutes: 30 },
    { id: `${r.id}_60`, minutes: 60 },
  ],
  included: false,
  from: 20,
  next: at("16:00"),
  needs: null,
  ...r,
});

export const rooms: Room[] = [
  room({
    id: "rm_sauna",
    name: "Sauna",
    about: "Bring a towel to sit on. Shower before you go in.",
    photo: { media: "med_sauna" },
    ages: { from: 16, to: null, in: "years" },
    lengths: [
      { id: "rm_sauna_30", minutes: 30 },
      { id: "rm_sauna_45", minutes: 45 },
      { id: "rm_sauna_60", minutes: 60 },
    ],
    included: true,
  }),
  room({
    id: "rm_ice",
    name: "Ice bath",
    photo: { media: "med_ice" },
    byPlace: true,
    most: 6,
    lengths: [{ id: "rm_ice_15", minutes: 15 }],
  }),
  room({ id: "rm_court", name: "Squash court", next: at("07:00", dayAfter(1)), from: 45 }),
  room({ id: "rm_studio", name: "Studio 2", most: 1, next: null }),
];

const STARTS = ["06:00", "08:00", "08:30", "09:00", "13:00", "13:30", "14:00", "14:30", "16:00"];

export const roomTimes = (input: In<"x.bookings.roomTimes">): Out<"x.bookings.roomTimes"> => {
  const r = rooms.find((x) => x.id === input.roomId) ?? (rooms[0] as Room);
  const length = r.lengths.find((l) => l.id === input.lengthId) ?? r.lengths[0];
  const people = input.people ?? 1;
  const court = r.id === "rm_court";
  const time = (date: string, start: string): Time => {
    const startsAt = at(start, date);
    return {
      startsAt,
      endsAt: later(startsAt, length?.minutes ?? 30),
      left: r.byPlace ? 4 : null,
      price: (court ? (start < "14:00" ? 45 : 60) : 20) + (people - 1) * 20,
      passes: null,
    };
  };
  return {
    timeZone: TIME_ZONE,
    currency: "AUD",
    room: {
      ...r,
      lengths: r.lengths.map((l) => ({ ...l, extra: 20 })),
      payThere: true,
      changeMinutes: 240,
    },
    days: [0, 1, 2, 4, 5, 7, 8, 9, 11, 13].map((n) => ({
      date: dayAfter(n),
      times: STARTS.filter((s) => n > 0 || s > "13:30").map((s) => time(dayAfter(n), s)),
    })),
  };
};

export const roomCheck = (input: In<"x.bookings.roomCheck">): Out<"x.bookings.roomCheck"> => {
  const { room: r, days } = roomTimes(input);
  const time = days.flatMap((d) => d.times).find((x) => x.startsAt === input.startsAt);
  const extras = ((input.people ?? 1) - 1) * 20;
  return {
    result: "check",
    startsAt: input.startsAt,
    endsAt: time?.endsAt ?? input.startsAt,
    timeZone: TIME_ZONE,
    holders: r.included ? [{ id: "mem_1", title: "Unlimited", left: 2, after: 1 }] : [],
    usedUp: null,
    extras,
    alone: time?.price ?? null,
    payThere: true,
    currency: "AUD",
    freeUntil: later(input.startsAt, -240),
  };
};

const mine = (m: Partial<Mine> & Pick<Mine, "id" | "startsAt" | "endsAt">): Mine => ({
  personId: "per_priya",
  adult: null,
  state: "booked",
  roomId: "rm_sauna",
  room: "Sauna",
  about: null,
  location: null,
  photo: null,
  lengthId: "rm_sauna_45",
  minutes: 45,
  timeZone: TIME_ZONE,
  people: 2,
  byPlace: false,
  included: true,
  owes: 20,
  freeUntil: later(m.startsAt, -240),
  guests: [],
  open: true,
  paid: null,
  orderId: null,
  ...m,
});

export const myRooms: Mine[] = [
  mine({ id: "rbk_1", startsAt: at("13:30", dayAfter(4)), endsAt: at("14:15", dayAfter(4)) }),
  mine({
    id: "rbk_late",
    startsAt: at("11:00"),
    endsAt: at("12:00"),
    room: "Squash court",
    roomId: "rm_court",
    minutes: 60,
    included: false,
    owes: 45,
    freeUntil: null,
  }),
];

// --- The desk ----------------------------------------------------------------------------------------

const item = (i: Partial<Item> & Pick<Item, "id" | "title" | "startsAt" | "endsAt">): Item => ({
  kind: "booking",
  freeAt: later(i.endsAt, 15),
  people: 1,
  personId: "per_x",
  included: true,
  owes: null,
  paid: false,
  byCard: false,
  paying: false,
  lengthId: "rm_sauna_60",
  note: null,
  gear: [],
  gearDue: 0,
  gearPaid: null,
  ...i,
});

export const saunaDay: Item[] = [
  item({
    id: "rbk_1",
    title: "Priya Nair",
    startsAt: at("06:30"),
    endsAt: at("07:15"),
    personId: "per_priya",
    people: 2,
    owes: 20,
    gear: [{ item: "gear_towel", name: "Towel", must: true, way: "borrow", price: 2 }],
    gearDue: 2,
  }),
  item({ id: "rbk_2", title: "Tom Whitfield", startsAt: at("09:00"), endsAt: at("10:00") }),
  item({
    id: "cls_1",
    kind: "class",
    title: "Recovery class",
    startsAt: at("12:00"),
    endsAt: at("13:00"),
    people: null,
    personId: null,
    lengthId: null,
  }),
  item({
    id: "blk_1",
    kind: "block",
    title: "Cleaning",
    startsAt: at("14:00"),
    endsAt: at("15:00"),
    people: null,
    personId: null,
    lengthId: null,
  }),
  item({
    id: "rbk_3",
    title: "June Papadopoulos-Henderson",
    startsAt: at("17:30"),
    endsAt: at("18:00"),
    included: false,
    owes: 45,
    note: "Paying by card when she comes.",
  }),
];

export const roomDay = (input: In<"x.bookings.roomDay">): Out<"x.bookings.roomDay"> => ({
  date: input.date ?? TODAY,
  today: TODAY,
  timeZone: TIME_ZONE,
  currency: "AUD",
  rooms: rooms
    .map((r) => ({
      id: r.id,
      name: r.name,
      location: r.location,
      bookable: true,
      byPlace: r.byPlace,
      most: r.most,
      hours: "business",
      lengths: r.lengths,
      items: r.id === "rm_sauna" ? saunaDay : [],
    }))
    .filter((r) => !input.roomId || r.id === input.roomId),
});

// --- The set-up screen ---------------------------------------------------------------------------------

const setUp = (s: Partial<SetUp> & Pick<SetUp, "id" | "name">): SetUp => ({
  about: null,
  location: null,
  photo: null,
  bookable: true,
  byPlace: false,
  most: 4,
  hours: "business",
  step: 30,
  keepFree: 0,
  aheadDays: 14,
  mostDay: 1,
  mostWeek: null,
  backToBack: false,
  changeMinutes: 240,
  payThere: true,
  agesFrom: null,
  agesTo: null,
  agesIn: "years",
  adultUnder: null,
  adultMost: null,
  adultPlace: null,
  bookingTick: null,
  needs: null,
  exclusive: true,
  lengths: [],
  times: [],
  soon: 0,
  ...s,
});

const length = (id: string, minutes: number, price: number | null, otherPrice: number | null) => ({
  id,
  minutes,
  price,
  otherPrice,
  extraPrice: 20,
});

export const setUpRooms: SetUp[] = [
  setUp({ id: "rm_floor", name: "Gym floor", bookable: false }),
  setUp({
    id: "rm_ice",
    name: "Ice bath",
    byPlace: true,
    most: 6,
    lengths: [length("rm_ice_15", 15, 10, 15)],
    hours: "staffed",
    soon: 31,
  }),
  setUp({
    id: "rm_sauna",
    name: "Sauna",
    about: "Bring a towel to sit on. Shower before you go in.",
    photo: { media: "med_sauna" },
    keepFree: 15,
    agesFrom: 16,
    lengths: [length("rm_sauna_30", 30, 15, 25), length("rm_sauna_45", 45, 20, 35)],
    times: [
      {
        weekdays: ["mon", "tue", "wed", "thu", "fri"],
        from: "00:00",
        until: "14:00",
        prices: [
          { minutes: 30, price: 10, otherPrice: 20 },
          { minutes: 45, price: 15, otherPrice: 25 },
        ],
      },
    ],
    soon: 9,
  }),
  setUp({
    id: "rm_court",
    name: "Squash court",
    hours: "own",
    lengths: [length("rm_court_30", 30, 25, 30), length("rm_court_60", 60, 45, 60)],
    soon: 1,
  }),
];

const booked = (input: { startsAt: string }, name = "Sauna") => ({
  result: "booked" as const,
  roomBookingId: "rbk_new",
  room: name,
  startsAt: input.startsAt,
  endsAt: later(input.startsAt, 45),
  timeZone: TIME_ZONE,
  people: 1,
  owes: null,
  freeUntil: later(input.startsAt, -240),
  message: `Booked: ${name}.`,
});

const nothingNeeded: Out<"x.bookings.whatToBring"> = {
  gear: [],
  know: [],
  rules: [],
  currency: "AUD",
  due: 0,
  paid: null,
};

/** A towel for the sauna, theirs or the gym's (stage 179). */
const saunaNeeds: Out<"x.bookings.whatToBring"> = {
  ...nothingNeeded,
  gear: [
    {
      id: "gear_towel",
      name: "Towel",
      must: true,
      ways: [
        { way: "own", price: 0, free: false },
        { way: "borrow", price: 2, free: false },
      ],
      said: null,
      start: "own",
      last: true,
    },
  ],
  know: ["Shower before you go in"],
};

export const roomAnswers: Answers<BookingsOperations> = {
  "me.family": familyOfThree,
  "x.bookings.rooms": { currency: "AUD", timeZone: TIME_ZONE, rooms },
  "x.bookings.roomTimes": roomTimes,
  "x.bookings.roomCheck": roomCheck,
  "x.bookings.whatToBring": (input) =>
    input.roomId === "rm_sauna" || input.roomBookingId ? saunaNeeds : nothingNeeded,
  "x.bookings.changeGear": { result: "saved", due: 0, paid: null },
  "x.bookings.gearPaid": { result: "saved", due: 2, paid: "at_desk" },
  "x.bookings.bookRoom": (input) =>
    booked(input, rooms.find((r) => r.id === input.roomId)?.name ?? "Sauna"),
  "x.bookings.myRooms": (input) => ({
    currency: "AUD",
    rooms: myRooms.filter((m) => !input.roomBookingId || m.id === input.roomBookingId),
  }),
  "x.bookings.cancelRoom": (input) => ({
    result: "cancelled",
    roomBookingId: input.roomBookingId,
    message: "Cancelled.",
  }),
  "x.bookings.moveRoom": (input) => ({ ...booked(input), fromRoomBookingId: input.roomBookingId }),
  "x.bookings.roomDay": roomDay,
  "x.bookings.roomSlots": (input) => {
    const { days, room: r } = roomTimes({
      roomId: input.roomId,
      ...(input.lengthId ? { lengthId: input.lengthId } : {}),
    });
    return { timeZone: TIME_ZONE, included: r.included, days };
  },
  "x.bookings.roomFor": (input) => booked(input),
  "x.bookings.roomMoveFor": (input) => ({
    ...booked(input),
    fromRoomBookingId: input.roomBookingId,
  }),
  "x.bookings.roomCancelFor": (input) => ({
    result: "cancelled",
    roomBookingId: input.roomBookingId,
    paid: false,
    refund: false,
  }),
  "x.bookings.roomPaid": (input) => ({
    result: "saved",
    roomBookingId: input.roomBookingId,
    paidAt: input.paid === false ? null : at("09:30"),
  }),
  "x.bookings.roomBlock": (input) =>
    input.cancel === undefined
      ? {
          result: "affected",
          bookings: [
            {
              roomBookingId: "rbk_3",
              personId: "per_june",
              name: "June Papadopoulos-Henderson",
              startsAt: at("17:30"),
              endsAt: at("18:00"),
              people: 1,
              paid: false,
              byCard: false,
            },
          ],
        }
      : { result: "blocked", blockId: "blk_new", cancelled: input.cancel.length },
  "x.bookings.roomUnblock": (input) => ({ result: "open", blockId: input.blockId }),
  "needs.choices": needsLists,
  "x.bookings.roomSetup": { currency: "AUD", locations: [], rooms: setUpRooms },
  "x.bookings.roomSave": (input) => ({
    result: "saved",
    roomId: input.roomId ?? "rm_new",
    bookable: input.bookable,
    lengthIds: input.lengths.map((l, i) => l.id ?? `len_new_${i}`),
  }),
  "settings.get": { baseCurrency: "AUD" },
  "openingHours.get": {
    things: [
      {
        object: "bookings.room",
        id: "rm_court",
        as: "own",
        own: [
          { days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], from: "06:00", to: "22:00" },
        ],
      },
    ],
  },
  "openingHours.set": { ok: true },
};

/** A picture for each room, drawn here rather than fetched: what an app's `mediaUrl` gives. */
export function roomPictureUrl(id: string, _width: number): string {
  const inside =
    id === "med_ice"
      ? `<rect width="960" height="320" fill="#123a52"/><rect y="110" width="960" height="210" fill="#2f86ad"/>` +
        `<g fill="#8ccbe6"><rect x="120" y="130" width="140" height="70" rx="14" transform="rotate(-6 190 165)"/>` +
        `<rect x="400" y="150" width="180" height="80" rx="14" transform="rotate(5 490 190)"/>` +
        `<rect x="700" y="125" width="150" height="75" rx="14" transform="rotate(-3 775 162)"/></g>`
      : `<rect width="960" height="320" fill="#6b3b22"/><circle cx="760" cy="80" r="110" fill="#c98a4b" opacity="0.5"/>` +
        `<circle cx="760" cy="80" r="48" fill="#ffd9a0"/><g fill="#a5663a"><rect y="190" width="960" height="34"/>` +
        `<rect y="236" width="960" height="34"/><rect y="282" width="960" height="38"/></g>` +
        `<rect x="120" y="130" width="170" height="130" rx="10" fill="#4d5063"/>` +
        `<g fill="#8f93ad"><circle cx="155" cy="125" r="22"/><circle cx="200" cy="115" r="25"/><circle cx="246" cy="126" r="22"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="320" viewBox="0 0 960 320" preserveAspectRatio="xMidYMid slice">${inside}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** The hooks over that gym, with some answers changed. */
export const roomHooks = (answers: Answers<BookingsOperations> = {}) =>
  createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, { ...roomAnswers, ...answers }),
  );
