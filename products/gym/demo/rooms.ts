// What members of the demo gym book for themselves (stage 158): a sauna booked whole, a recovery
// room and open mats shared by the place, and a court with a cheaper price before 2 pm on weekdays.
// Each is set up as a person does on the Rooms set-up screen, then a few people book them.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  type Random,
  ref,
  weekday,
} from "@composable-os/demo-data";
import { PARENT } from "./family.ts";
import type { Member, PlanKey } from "./members.ts";
import { AT_MAIN } from "./places.ts";

interface DemoLength {
  minutes: number;
  price: number;
  otherPrice: number;
  extraPrice?: number;
}

interface DemoRoom {
  key: string;
  name: string;
  about: string;
  byPlace?: boolean;
  most: number;
  keepFree?: number;
  aheadDays?: number;
  mostDay?: number;
  backToBack?: boolean;
  agesFrom?: number;
  lengths: readonly DemoLength[];
  /** Cheaper on weekdays before 2 pm: each length's prices then. */
  weekdays?: readonly Omit<DemoLength, "extraPrice">[];
  /** The plans it is included in, with how many a week. */
  plans: readonly { plan: PlanKey; uses: number | null }[];
}

const BOOKED: readonly DemoRoom[] = [
  {
    key: "sauna",
    name: "Sauna",
    about: "A private sauna for one or two. Bring a towel and some water.",
    most: 2,
    keepFree: 15,
    agesFrom: 16,
    lengths: [
      { minutes: 30, price: 25, otherPrice: 35, extraPrice: 15 },
      { minutes: 45, price: 35, otherPrice: 45, extraPrice: 20 },
    ],
    plans: [{ plan: "unlimited", uses: null }],
  },
  {
    key: "recovery",
    name: "Recovery room",
    about: "Compression boots, rollers and mats. Four people at a time.",
    byPlace: true,
    most: 4,
    lengths: [
      { minutes: 30, price: 10, otherPrice: 15 },
      { minutes: 60, price: 18, otherPrice: 25 },
    ],
    plans: [
      { plan: "unlimited", uses: null },
      { plan: "three", uses: null },
    ],
  },
  {
    key: "court",
    name: "Court",
    about: "The whole court, for a hit or a game. Rackets are at the desk.",
    most: 4,
    aheadDays: 14,
    mostDay: 2,
    backToBack: true,
    lengths: [{ minutes: 60, price: 40, otherPrice: 60 }],
    weekdays: [{ minutes: 60, price: 30, otherPrice: 45 }],
    plans: [],
  },
];

export function roomSteps(o: DemoOptions, r: Random, list: Member[]): DemoStep[] {
  const at = (day: number, time: string) => localInstant(addDays(o.anchor, day), time, o.timeZone);
  const steps: DemoStep[] = imports(
    "bookings.room",
    BOOKED.map((room) => ({
      key: `room:${room.key}`,
      values: { name: room.name, location: AT_MAIN },
    })),
  );
  steps.push(
    ...imports(
      "bookings.roomlength",
      BOOKED.flatMap((room) =>
        room.lengths.map((l) => ({
          key: `roomlength:${room.key}:${l.minutes}`,
          values: {
            title: `${room.name}, ${l.minutes} min`,
            room: ref(`room:${room.key}`),
            minutes: l.minutes,
          },
        })),
      ),
    ),
  );
  for (const { key, plans, lengths, weekdays, ...room } of BOOKED) {
    steps.push(
      {
        key: `open:room:${key}`,
        op: "x.bookings.roomSave",
        input: {
          roomId: ref(`room:${key}`),
          ...room,
          bookable: true,
          lengths: lengths.map((l) => ({ id: ref(`roomlength:${key}:${l.minutes}`), ...l })),
          times: weekdays
            ? [
                {
                  weekdays: ["mon", "tue", "wed", "thu", "fri"],
                  from: "00:00",
                  until: "14:00",
                  prices: weekdays,
                },
              ]
            : [],
        },
      },
      {
        key: `plans:room:${key}`,
        op: "x.memberships.roomPlansSave",
        input: {
          roomId: ref(`room:${key}`),
          plans: plans.map((p) => ({ id: ref(`plan:${p.plan}`), uses: p.uses })),
        },
      },
    );
  }

  // Who has them over the next few days. A parent has the sauna (her age is on file); the rest are
  // in the two with no ages.
  const book = (
    key: string,
    who: string,
    room: string,
    minutes: number,
    startsAt: string,
    people: number,
    pays: "there" | "paid",
  ): DemoStep => ({
    key: `roombooking:${key}`,
    op: "x.bookings.roomFor",
    input: {
      roomId: ref(`room:${room}`),
      lengthId: ref(`roomlength:${room}:${minutes}`),
      personId: ref(who),
      startsAt,
      people,
      pays,
      sure: true,
    },
    tolerate: ["refused"],
    together: "rooms",
  });
  steps.push(book("family", PARENT, "sauna", 45, at(2, "17:30"), 2, "there"));
  const regulars = list.filter((m) => m.habit === "regular");
  for (const day of [0, 1, 2, 3]) {
    const [first, second, third] = [0, 1, 2].map(() => r.pick(regulars));
    const late = weekday(addDays(o.anchor, day)) > 4 ? "10:00" : "17:30";
    for (const [who, minutes, time] of [
      [first, 60, late],
      [second, 30, late],
    ] as const) {
      if (!who) continue;
      steps.push(
        book(`recovery:${day}:${minutes}`, who.key, "recovery", minutes, at(day, time), 1, "there"),
      );
    }
    if (third)
      steps.push(book(`court:${day}`, third.key, "court", 60, at(day, "12:00"), 2, "paid"));
  }
  return steps;
}
