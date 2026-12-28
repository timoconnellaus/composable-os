// Challenges in words (stage 184), for the member's app and for staff: what counts, how far along
// someone is, what they pay and what they get. Plain functions over the host's answers: who may
// join, what counts and who is on a board are the host's. Nothing here says anybody is behind.
import { formatDay, formatMajor, plural } from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import { type ResultMeasure, resultText } from "@composable-os/sdk/result-words";
import type { challenge, challenges } from "../challenge-tools.ts";
import type { Counts, Unit } from "../names.ts";

export type Challenge = z.output<(typeof challenges)["output"]>["challenges"][number];
export type ChallengePage = z.output<(typeof challenge)["output"]>;
export type Board = NonNullable<ChallengePage["boardOf"]>;

/** The test a challenge is about, as far as its results need words. */
export type TestShown = { name: string; measure: ResultMeasure | null } | null;
/** What a number of a challenge is of. */
export type Counted = { counts: Counts; unit: Unit | null };

const NOUNS: Record<Exclude<Counts, "log" | "test">, [string, string]> = {
  classes: ["class", "classes"],
  visits: ["visit", "visits"],
  workouts: ["workout", "workouts"],
};
const UNIT_NOUNS: Record<Unit, [string, string]> = {
  km: ["km", "km"],
  miles: ["mile", "miles"],
  metres: ["metre", "metres"],
  minutes: ["minute", "minutes"],
  hours: ["hour", "hours"],
  steps: ["step", "steps"],
  reps: ["rep", "reps"],
};
const nounsOf = ({ counts, unit }: Counted): [string, string] =>
  counts === "log"
    ? unit
      ? UNIT_NOUNS[unit]
      : ["", ""]
    : counts === "test"
      ? ["", ""]
      : NOUNS[counts];

/** "10,000", "5.5". */
const written = (n: number) => (Math.round(n * 100) / 100).toLocaleString("en");

/** What a number of it is called: "classes", "km". */
export const nounOf = (c: Counted, count: number): string => nounsOf(c)[count === 1 ? 0 : 1];

/** A number of what counts: "14 classes", "5.5 km", "8:21". */
export function amountWords(c: Counted, value: number, test: TestShown = null): string {
  if (c.counts === "test") return test?.measure ? resultText(test.measure, value) : written(value);
  return `${written(value)} ${nounOf(c, value)}`.trim();
}

/**
 * A number as somebody typed it: "10,000" is ten thousand, "5,5" and "5.5" five and a half. Null
 * for anything else, "10.000" too, which could be either.
 */
export function numberTyped(typed: string): number | null {
  const said = typed.trim();
  if (/^[1-9]\d{0,2}(,\d{3})+(\.\d{1,2})?$/.test(said)) return Number(said.replace(/,/g, ""));
  return /^\d+([.,]\d{1,2})?$/.test(said) ? Number(said.replace(",", ".")) : null;
}

/** What one that counted is called: the class's name, or what it was: "Visit". */
export function lastTitle(c: Counted, title: string | null): string {
  const noun = nounOf(c, 1) || "result";
  return title ?? noun.charAt(0).toUpperCase() + noun.slice(1);
}

/** What staff changed of somebody's count: "1 class added", "2 classes taken off". */
export const correctionWords = (c: Counted, amount: number): string =>
  `${amountWords(c, Math.abs(amount))} ${amount < 0 ? "taken off" : "added"}`;

const shortDay = (date: string) => formatDay(date, { weekday: "short", year: false });

/** What it is about in one line: "20 classes by Sun 14 Mar", "As many km as you can by …". */
export function goalWords(
  c: Counted & { target: number | null; until: string | null },
  test: TestShown = null,
): string {
  const by = c.until ? ` by ${shortDay(c.until)}` : "";
  if (c.counts === "test") return `Your best ${test?.name ?? "result"}${by}`;
  if (c.target === null) return `As many ${nounOf(c, 2)} as you can${by}`;
  return `${amountWords(c, c.target)}${by}`;
}

type Progress = Counted & Pick<Challenge, "target" | "value" | "counted">;
/** How far along they are: "14 of 30 classes", "9 classes", "8:21", "No result yet". */
export function progressWords(c: Progress, test: TestShown = null): string {
  if (c.counts === "test") return c.counted ? amountWords(c, c.value, test) : "No result yet";
  return c.target === null
    ? amountWords(c, c.value)
    : `${written(c.value)} of ${amountWords(c, c.target)}`;
}

/** How much of the target is done, 0 to 1; null without one. */
export const shareOf = (c: Pick<Challenge, "target" | "value">): number | null =>
  c.target ? Math.min(1, Math.max(0, c.value / c.target)) : null;

/** When it starts, how long is left, or when it ended. */
export function whenWords(
  c: Pick<Challenge, "from" | "until" | "started" | "over" | "daysLeft">,
): string {
  if (!c.started && c.from) return `Starts ${shortDay(c.from)}`;
  if (c.over) return c.until ? `Ended ${shortDay(c.until)}` : "Over";
  return c.daysLeft === 1 ? "Last day today" : `${c.daysLeft} days left`;
}

/** Its days: "Mon 18 Jan to Sun 14 Mar". */
export const daysWords = (c: Pick<Challenge, "from" | "until">): string =>
  [c.from, c.until].flatMap((day) => (day ? [shortDay(day)] : [])).join(" to ");

/** The most things a day this suggests: more than one a day is nobody's plan. */
const WEEK = 7;

/**
 * What is still to do and, when that is in reach, how much a week does it. Someone who can't get
 * there any more is told how many are left and nothing else.
 */
export function toGoWords(
  c: Counted & Pick<Challenge, "target" | "value" | "daysLeft" | "started" | "over" | "made">,
): { title: string; line: string } | null {
  if (c.target === null || c.made || c.over) return null;
  const left = c.target - c.value;
  const title = `${amountWords(c, left).replace(` ${nounOf(c, left)}`, "")} to go`;
  if (!c.started || c.daysLeft < WEEK) return { title, line: "" };
  const week = Math.ceil(left / (c.daysLeft / WEEK));
  if (c.counts !== "log" && week > WEEK) return { title, line: "" };
  return { title, line: `About ${written(week)} a week gets you there.` };
}

/** How many are in it. */
export const peopleWords = (people: number): string =>
  people === 0 ? "Be the first to join" : `${plural(people, "person is", "people are")} in`;

/** What counts, for someone deciding: a line of it. */
export function countsWords(page: Pick<ChallengePage, "challenge" | "classes" | "test">): string {
  const { challenge: c, classes, test } = page;
  switch (c.counts) {
    case "classes":
      return classes.length ? `${listed(classes)} classes you come to` : "Any class you come to";
    case "visits":
      return "Each time you come in";
    case "workouts":
      return "Each workout you finish in the app";
    case "log":
      return `The ${nounOf(c, 2)} you add here`;
    case "test":
      return test ? `Your best result in ${test.name}` : "Your best result";
  }
}

const listed = (names: readonly string[]): string =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

type Prized = Pick<Challenge, "prize" | "prizeCredit" | "prizeText">;
/** What someone who makes it gets; null: nothing beside having done it. */
export function prizeWords(c: Prized, currency: string | null): string | null {
  if (c.prize === "credit") {
    return c.prizeCredit ? `${formatMajor(c.prizeCredit, currency)} credit` : null;
  }
  if (c.prize === "draw") return c.prizeText ? `An entry in the draw for ${c.prizeText}` : null;
  return c.prize === "product" ? c.prizeText : null;
}

/** What they pay to join. */
export const priceWords = (price: number, currency: string | null): string =>
  price > 0 ? formatMajor(price, currency) : "Free";

/** A row of the board: its place ("2"), or in bands nothing, and what it says at the end. */
export function boardValue(
  c: Counted,
  row: Pick<Board["rows"][number], "value" | "band">,
  test: TestShown = null,
): string {
  if (row.band !== null) {
    return row.band > 0 ? `${written(row.band)} or more` : "Started";
  }
  return row.value === null
    ? ""
    : c.counts === "test"
      ? amountWords(c, row.value, test)
      : written(row.value);
}

/** The short name others read: "Priya N". */
export const onBoardWords = (name: string | null): string =>
  name ? `On the board as ${name}` : "On the board";
