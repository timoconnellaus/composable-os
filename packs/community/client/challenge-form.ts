// What the challenge editor holds while a challenge is typed (stage 184), and what it saves: plain
// functions, no markup. Amounts and counts are kept as written, so a half-typed one is not lost.
// What is refused (body weight, what counts once people are in) is the host's; this says what is
// missing before asking it.
import {
  type AgeRange,
  addDays,
  ageRange,
  ageWords,
  anyone,
  formatDay,
  formatMajor,
  pickedWords,
  type WhoPick,
  whoPickOf,
  whoPickProblem,
  whoSaved,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type {
  challengeList,
  challengePeople,
  givePrizes,
  saveChallenge,
} from "../challenge-staff.ts";
import type { Counts, Prize, Unit } from "../names.ts";
import { amountWords, daysWords, goalWords, prizeWords } from "./challenges.ts";

export { COUNTS, LOG_MOST, PRIZES, UNITS } from "../names.ts";

export type ChallengeList = z.output<(typeof challengeList)["output"]>;
export type StaffChallenge = ChallengeList["challenges"][number];
export type ChallengePeople = z.output<(typeof challengePeople)["output"]>;
export type ChallengePerson = ChallengePeople["people"][number];
export type PrizesGiven = z.output<(typeof givePrizes)["output"]>;
export type ChallengeInput = z.input<(typeof saveChallenge)["input"]>;

/** How long one lasts, as the sentence offers it; "day": until a day of their own. */
export const LENGTHS = ["1", "2", "3", "4", "6", "8", "10", "12"] as const;
const OWN_DAY = "day";
export const lengthWords = (weeks: string): string =>
  weeks === OWN_DAY ? "a day you pick" : weeks === "1" ? "1 week" : `${weeks} weeks`;

export interface ChallengeForm {
  /** Null: a new one. */
  challengeId: string | null;
  phase: StaffChallenge["phase"];
  name: string;
  about: string;
  picture: string | null;
  counts: Counts;
  unit: Unit | "";
  /** Empty: as many as they can. */
  target: string;
  /** Some class types only; empty: any. */
  classTypes: string[];
  test: string;
  from: string;
  /** Weeks, or "day" for `until`. */
  weeks: string;
  until: string;
  /** Empty: to the last day. */
  joinUntil: string;
  /** For people on a plan. Empty: free. */
  price: string;
  /** For everybody else. Empty: the same. */
  otherPrice: string;
  board: boolean;
  bands: boolean;
  prize: Prize;
  prizeCredit: string;
  prizeText: string;
  shoutOut: boolean;
  group: boolean;
  /** Its people chat in the group. */
  chat: boolean;
  program: string;
  ages: AgeRange | null;
  who: WhoPick;
}

/** A new one, as the plan starts it: 20 classes in 8 weeks, free, with a board. */
export const blankChallenge = (ways: readonly Counts[], today: string): ChallengeForm => {
  const counts = ways.includes("classes") ? "classes" : (ways[0] ?? "log");
  return {
    challengeId: null,
    phase: "draft",
    name: "",
    about: "",
    picture: null,
    counts,
    unit: "",
    target: "20",
    classTypes: [],
    test: "",
    from: today,
    weeks: "8",
    until: "",
    joinUntil: "",
    price: "",
    otherPrice: "",
    board: true,
    bands: false,
    prize: "none",
    prizeCredit: "",
    prizeText: "",
    shoutOut: false,
    group: false,
    chat: false,
    program: "",
    ages: null,
    who: anyone(),
  };
};

const typed = (n: number | null) => (n === null ? "" : String(n));

export function challengeFormOf({ challenge: c, setUp, group }: ChallengePeople): ChallengeForm {
  const weeks = LENGTHS.find((n) => c.from && c.until === lastDay(c.from, n));
  return {
    challengeId: c.id,
    phase: c.phase,
    name: c.name,
    about: c.about ?? "",
    picture: c.picture,
    counts: c.counts,
    unit: c.unit ?? "",
    target: typed(c.target),
    classTypes: setUp.classTypes,
    test: setUp.test ?? "",
    from: c.from ?? "",
    weeks: weeks ?? OWN_DAY,
    until: c.until ?? "",
    joinUntil: c.joinUntil && c.joinUntil !== c.until ? c.joinUntil : "",
    price: typed(setUp.price),
    otherPrice: typed(setUp.otherPrice),
    board: c.board,
    bands: c.bands,
    prize: c.prize,
    prizeCredit: typed(c.prizeCredit),
    prizeText: c.prizeText ?? "",
    shoutOut: c.shoutOut,
    group: group !== null,
    chat: group?.chat ?? false,
    program: setUp.program ?? "",
    ages: ageRange(setUp.agesFrom, setUp.agesTo, setUp.agesIn),
    who: whoPickOf(setUp),
  };
}

const lastDay = (from: string, weeks: string) => addDays(from, Number(weeks) * 7 - 1);

/** Its last day: so many weeks from the first, or the day picked. */
export const untilOf = (form: Pick<ChallengeForm, "from" | "weeks" | "until">): string =>
  form.weeks === OWN_DAY ? form.until : form.from ? lastDay(form.from, form.weeks) : "";

const amountOf = (value: string): number | null => {
  const text = value.trim().replace(/,/g, "");
  return /^\d+(\.\d{1,2})?$/.test(text) ? Number(text) : null;
};

export type ChallengeField =
  | "name"
  | "counts"
  | "target"
  | "unit"
  | "test"
  | "dates"
  | "joinUntil"
  | "price"
  | "prize"
  | "who";
export type ChallengeProblems = Partial<Record<ChallengeField, string>>;

/** What is missing or wrong, by field; null when it can be saved. A draft needs its name only. */
export function challengeProblems(form: ChallengeForm, onHome: boolean): ChallengeProblems | null {
  const out: ChallengeProblems = {};
  const until = untilOf(form);
  if (!form.name.trim()) out.name = "Add a name";
  if (form.target.trim() && form.counts !== "test" && !amountOf(form.target)) {
    out.target = "How many is a number above 0";
  }
  for (const price of [form.price, form.otherPrice]) {
    if (price.trim() && amountOf(price) === null) out.price = "A price is a number, such as 60";
  }
  if (form.prize === "credit" && form.prizeCredit.trim() && !amountOf(form.prizeCredit)) {
    out.prize = "Credit is an amount above 0";
  }
  const who = whoPickProblem(form.who);
  if (who) out.who = who;
  if (form.from && until && until < form.from) out.dates = "The last day is before the first";
  if (form.joinUntil && until && form.joinUntil > until) {
    out.joinUntil = "People join by its last day";
  }
  if (onHome) {
    if (!form.from) out.dates = "Pick the day it starts";
    else if (!until) out.dates = "Pick its last day";
    if (form.counts === "log" && !form.unit) out.unit = "Pick what they log";
    if (form.counts === "test" && !form.test) out.test = "Pick the test";
    if (form.prize === "credit" && !form.prizeCredit.trim()) out.prize = "Say how much credit";
    if (form.prize === "product" && !form.prizeText.trim()) out.prize = "Say what they get";
    if (form.prize === "draw" && !form.prizeText.trim()) out.prize = "Say what the draw is for";
  }
  return Object.keys(out).length ? out : null;
}

/** What is saved: only what goes with what is picked. */
export function challengeInput(form: ChallengeForm, onHome: boolean): ChallengeInput {
  const { ages, counts, prize } = form;
  return {
    ...(form.challengeId ? { challengeId: form.challengeId } : {}),
    name: form.name.trim(),
    about: form.about.trim() || null,
    picture: form.picture,
    counts,
    unit: counts === "log" ? form.unit || null : null,
    target: counts === "test" ? null : amountOf(form.target),
    from: form.from || null,
    until: untilOf(form) || null,
    joinUntil: form.joinUntil || null,
    price: amountOf(form.price) || null,
    otherPrice: amountOf(form.otherPrice),
    board: form.board,
    bands: form.board && form.bands && counts !== "test",
    prize,
    prizeCredit: prize === "credit" ? amountOf(form.prizeCredit) : null,
    prizeText: prize === "product" || prize === "draw" ? form.prizeText.trim() || null : null,
    shoutOut: form.shoutOut,
    group: form.group,
    chat: form.group && form.chat,
    classTypes: counts === "classes" ? form.classTypes : [],
    test: counts === "test" ? form.test || null : null,
    program: form.program || null,
    agesFrom: ages?.from ?? null,
    agesTo: ages?.to ?? null,
    agesIn: ages?.in ?? null,
    ...whoSaved(form.who),
    onHome,
  };
}

/** The challenge as people would read it, for the preview beside the editor. */
export function previewOf(
  form: ChallengeForm,
  names: { test: string | null; plans: ReadonlyMap<string, string> },
  currency: string | null,
): { name: string; goal: string; days: string; price: string; prize: string | null; who: string } {
  const until = untilOf(form) || null;
  const of = {
    counts: form.counts,
    unit: form.unit || null,
    target: form.counts === "test" ? null : amountOf(form.target),
    from: form.from || null,
    until,
  };
  const own = amountOf(form.price) ?? 0;
  const other = amountOf(form.otherPrice) ?? own;
  const says = (price: number) => (price > 0 ? formatMajor(price, currency) : "free");
  const both = own === other ? says(own) : `${says(own)} on a plan, ${says(other)} without one`;
  const who = pickedWords(form.who, { proofs: new Map(), plans: names.plans });
  return {
    name: form.name.trim(),
    goal: goalWords(of, names.test ? { name: names.test, measure: null } : null),
    days: daysWords(of),
    price: both.charAt(0).toUpperCase() + both.slice(1),
    prize: prizeWords(
      { prize: form.prize, prizeCredit: amountOf(form.prizeCredit), prizeText: form.prizeText },
      currency,
    ),
    who: [form.ages ? ageWords(form.ages) : null, who ? `For ${who}` : null]
      .filter(Boolean)
      .join(" · "),
  };
}

const short = (date: string) => formatDay(date, { weekday: "short", year: false });

/** One in the staff's list, in a line: "20 classes · Mon 18 Jan to Sun 14 Mar". */
export const challengeLine = (c: StaffChallenge): string =>
  [
    c.counts === "test"
      ? "Best result in a test"
      : c.target === null
        ? `As many ${amountWords(c, 2).replace("2 ", "")} as they can`
        : amountWords(c, c.target),
    daysWords(c) || "No dates yet",
  ].join(" · ");

/** When someone last did something that counted: "Tue 2 Mar"; "Nothing yet". */
export const lastWords = (one: Pick<ChallengePerson, "last">, zone?: string | null): string =>
  one.last
    ? `Last ${formatDay(one.last, { weekday: "short", year: false, ...(zone ? { zone } : {}) })}`
    : "Nothing yet";

/** Days without anything that counted before somebody shows under "Stopped". */
export const QUIET_DAYS = 14;

/**
 * Who has gone quiet while it is on, for staff alone: they have not made it, and nothing of theirs
 * counted for two weeks, or since it started. The people themselves are never told so.
 */
export function goneQuiet(
  one: Pick<ChallengePerson, "last" | "made" | "paying">,
  c: Pick<StaffChallenge, "from" | "phase">,
  today: string,
): boolean {
  if (c.phase !== "on" || one.made || one.paying) return false;
  const since = one.last ? one.last.slice(0, 10) : c.from;
  return since !== null && addDays(since, QUIET_DAYS) <= today;
}

export const joinByWords = (date: string): string => `Join by ${short(date)}`;
