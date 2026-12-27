// Dummy data the challenge previews share (stage 184): one studio's challenges as a member and as
// staff read them.
import type { CommunityOperations } from "@composable-os/pack-community/client";
import { at, dayAfter, TODAY } from "../../src/fake.ts";

type Out<K extends keyof CommunityOperations> = CommunityOperations[K]["output"];
type Page = Out<"x.community.challenge">;
type Challenge = Page["challenge"];

const spring: Challenge = {
  id: "chl_20",
  name: "20 classes in 8 weeks",
  about: "Come when you can. Any class counts, and so does a make-up.",
  picture: null,
  counts: "classes",
  unit: null,
  target: 20,
  from: "2026-01-18",
  until: "2026-03-14",
  joinUntil: "2026-03-14",
  board: true,
  bands: false,
  prize: "credit",
  prizeCredit: 20,
  prizeText: null,
  shoutOut: true,
  state: "in",
  people: 61,
  value: 14,
  counted: true,
  started: true,
  over: false,
  daysLeft: 13,
  price: 0,
  currency: "GBP",
  made: false,
};
const run: Challenge = {
  ...spring,
  id: "chl_run",
  name: "50 km in March",
  about: "Walk it, run it or row it. Add what you did here.",
  counts: "log",
  unit: "km",
  target: 50,
  from: "2026-03-01",
  until: "2026-03-31",
  joinUntil: "2026-03-20",
  prize: "draw",
  prizeCredit: null,
  prizeText: "a month free",
  shoutOut: false,
  state: "open",
  people: 23,
  value: 0,
  counted: false,
  daysLeft: 30,
};

export const challenges: Out<"x.community.challenges"> = { challenges: [spring, run] };

const base: Page = {
  challenge: spring,
  classes: [],
  test: null,
  program: false,
  group: null,
  chat: null,
  last: [],
  logs: [],
  boardOf: null,
  zone: "Europe/London",
  today: TODAY,
};
const row = (place: number, name: string, value: number, more = {}) => ({
  name,
  picture: null,
  you: false,
  place,
  value,
  band: null,
  ...more,
});
/** Someone who is in it, on its board. */
export const joined: Page = {
  ...base,
  group: "20 classes in 8 weeks",
  chat: { id: "grp_run", unread: 3 },
  last: [
    { title: "Reformer", at: at("18:20", dayAfter(-1)), amount: 1 },
    { title: "Mat", at: at("06:50", dayAfter(-3)), amount: 1 },
    { title: "Reformer", at: at("18:20", dayAfter(-5)), amount: 1 },
  ],
  boardOf: {
    rows: [
      row(1, "Tom F", 18, { picture: "mfl_tom" }),
      row(2, "Mei Z", 16),
      row(3, "Priya N", 14, { you: true }),
      row(3, "Dean H", 14),
      row(5, "Ana R", 11),
    ],
    count: 5,
    you: true,
  },
};
/** Someone deciding. */
export const deciding: Page = { ...base, challenge: run };
/** Adding their own numbers, and off the board. */
export const logging: Page = {
  ...base,
  challenge: { ...run, state: "in", value: 14.5, counted: true, people: 24 },
  logs: [
    { id: "log_3", amount: 2, date: TODAY, note: "The Sunday walk", yours: false },
    { id: "log_2", amount: 7.5, date: TODAY, note: null, yours: true },
    { id: "log_1", amount: 5, date: dayAfter(-1), note: null, yours: true },
  ],
  boardOf: { rows: [row(1, "Mei Z", 21), row(2, "Sol K", 9)], count: 2, you: false },
};
/** It is done. */
export const made: Page = {
  ...joined,
  challenge: { ...spring, value: 20, made: true },
};

type List = Out<"x.community.challengeList">;
type People = Out<"x.community.challengePeople">;
const listed = (
  {
    state: _s,
    counted: _c,
    started: _t,
    over: _o,
    daysLeft: _d,
    price: _p,
    currency: _u,
    made: _m,
    value: _v,
    ...one
  }: Challenge,
  phase: List["challenges"][number]["phase"],
  people = one.people,
): List["challenges"][number] => ({ ...one, phase, people });

export const challengeList: List = {
  challenges: [
    listed(spring, "on"),
    listed(run, "on"),
    listed(
      {
        ...spring,
        id: "chl_row",
        name: "Row 100 km",
        counts: "log",
        unit: "km",
        target: 100,
        from: "2026-04-06",
        until: "2026-05-31",
      },
      "coming",
      0,
    ),
    listed(
      { ...spring, id: "chl_plank", name: "Early mornings", from: null, until: null },
      "draft",
      0,
    ),
    listed(
      {
        ...spring,
        id: "chl_dec",
        name: "12 classes in December",
        target: 12,
        from: "2025-12-01",
        until: "2025-12-31",
      },
      "over",
      44,
    ),
  ],
  ways: ["classes", "visits", "workouts", "log", "test"],
  currency: "GBP",
  today: TODAY,
};

const person = (
  n: number,
  name: string,
  value: number,
  last: string | null,
  more: Partial<People["people"][number]> = {},
): People["people"][number] => ({
  entryId: `ent_${n}`,
  personId: `per_${n}`,
  name,
  paying: false,
  value,
  last,
  made: value >= 20,
  prizeAt: null,
  paid: null,
  shoutOut: false,
  ...more,
});
export const challengePeople: People = {
  challenge: listed(spring, "on", 7),
  setUp: {
    price: null,
    otherPrice: null,
    classTypes: [],
    test: null,
    program: null,
    agesFrom: null,
    agesTo: null,
    agesIn: null,
    whoCan: [],
    whoAway: null,
    whoPostcodes: null,
    whoProofs: [],
    whoPlans: [],
  },
  group: { id: "grp_20", name: "20 classes in 8 weeks", chat: true },
  shoutOut: { words: "Ana R and Tom F did it: 20 classes in 8 weeks.", postedAt: null },
  people: [
    person(1, "Ana Rossi", 22, at("18:20", dayAfter(-1)), { prizeAt: at("09:00"), shoutOut: true }),
    person(2, "Tom Fielding", 21, at("06:50", dayAfter(-2)), { shoutOut: true }),
    person(3, "Mei Zhang", 20, at("18:20", dayAfter(-2))),
    person(4, "Priya Nair", 14, at("18:20", dayAfter(-1))),
    person(5, "Dean Hollis", 11, at("07:00", dayAfter(-4))),
    person(6, "Sol Kerr", 4, at("07:00", dayAfter(-20))),
    person(7, "Una Black", 0, null),
  ],
  fixed: true,
};
