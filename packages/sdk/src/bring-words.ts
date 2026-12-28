// What to bring, and the numbers a business's own words state (stage 179, ADRs 2390 to 2392), with
// nothing else: the host, a pack's tools and the apps' screens all say them the same way, and an app
// takes no schema with it.

/** How somebody gets a thing they need: their own, borrowed, bought, or going without it. */
export const GEAR_WAYS = ["own", "borrow", "buy", "none"] as const;
export type GearWay = (typeof GEAR_WAYS)[number];

/** One thing a class, a room or a one to one asks for, as the host answers it for one person. */
export interface GearOption {
  id: string;
  name: string;
  /** They cannot book without saying how they have it. */
  must: boolean;
  /** The ways offered. `own` is always one of them. */
  ways: { way: GearWay; price: number; free: boolean }[];
  /** Ways usually offered that none are left for. */
  gone?: GearWay[];
  /** What to start from: their last answer, else what the business starts everybody on. */
  start: GearWay | null;
  /** The start is what they said last time. */
  last: boolean;
}

/** One thing somebody was asked for, as it is kept on what they booked. */
export interface GearChoice {
  item: string;
  name: string;
  must: boolean;
  /** Null: they have not said. */
  way: GearWay | null;
  /** What it costs them. 0 for their own, and for one that is free with their plan. */
  price: number;
}

/** A line of "Good to know", as it is kept. */
export interface KnowLine {
  text: string;
  /** How the time is said: "in the 12 hours before", or "10 minutes early". Empty: no time. */
  when?: "before" | "early";
  amount?: number;
  unit?: KnowUnit;
}
export const KNOW_UNITS = ["minutes", "hours", "days", "weeks"] as const;
export type KnowUnit = (typeof KNOW_UNITS)[number];

/** A number a setting holds that a business's words may state: `{free cancel time}`. */
export interface SaidNumber {
  /** The name between the braces. */
  name: string;
  /** What it says now: "4 hours". */
  words: string;
  /** What it is, for whoever is writing: the setting's label. */
  label: string;
}

const count = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

/** Minutes as a sentence says them: "15 minutes", "4 hours", "2 days". */
export function minutesInWords(minutes: number): string {
  if (minutes > 0 && minutes % 1440 === 0) return count(minutes / 1440, "day");
  if (minutes > 0 && minutes % 60 === 0) return count(minutes / 60, "hour");
  return count(minutes, "minute");
}

/** A setting's number in words, by what it counts. */
export function saidAs(value: number, as: "minutes" | "days" | "number"): string {
  if (as === "minutes") return minutesInWords(value);
  if (as === "days") {
    return value > 0 && value < 1 ? count(value * 24, "hour") : count(value, "day");
  }
  return String(value);
}

// At least two words between the braces, so it is never one of the platform's own single-word
// blanks ({name}, {member}) nor a product word ({term:customer}).
const SAID = /\{([a-z]+(?: [a-z]+){1,5})\}/g;
export const SAID_NAME = /^[a-z]+(?: [a-z]+){1,5}$/;

/** The names a text states, in the order it states them. */
export function statedNames(text: string): string[] {
  return [...new Set([...text.matchAll(SAID)].map((m) => m[1] as string))];
}

/** The text with each number it names put in. A name nothing answers to stays as it was typed. */
export function fillNumbers(text: string, numbers: readonly SaidNumber[]): string {
  if (!text.includes("{")) return text;
  const words = new Map(numbers.map((n) => [n.name, n.words]));
  return text.replace(SAID, (whole, name: string) => words.get(name) ?? whole);
}

/** Every text of a document, filled. Keys and anything that is not text are left alone. */
export function fillDocument<T>(value: T, numbers: readonly SaidNumber[]): T {
  if (typeof value === "string") return fillNumbers(value, numbers) as T;
  if (Array.isArray(value)) return value.map((v) => fillDocument(v, numbers)) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => [key, fillDocument(v, numbers)]),
    ) as T;
  }
  return value;
}

/** The names a document states. */
export function statedInDocument(value: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === "string") for (const name of statedNames(v)) out.add(name);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(value);
  return [...out];
}

const unitWords = (amount: number, unit: KnowUnit) =>
  amount === 1 ? unit.slice(0, -1) : `${amount} ${unit}`;

/** "No shaving in the 12 hours before", "Arrive 10 minutes early", "Bring water and a towel". */
export function knowLineWords(line: KnowLine): string {
  const text = line.text.trim().replace(/[.\s]+$/, "");
  if (!line.when || !line.amount || !line.unit) return text;
  return line.when === "before"
    ? `${text} in the ${unitWords(line.amount, line.unit)} before`
    : `${text} ${count(line.amount, line.unit.slice(0, -1))} early`;
}

/** The lines of a "Good to know" field, whatever it holds. */
export function knowLinesOf(value: unknown): KnowLine[] {
  const lines = (value as { lines?: unknown } | null | undefined)?.lines;
  return Array.isArray(lines)
    ? lines.filter((l): l is KnowLine => typeof l?.text === "string" && l.text.trim().length > 0)
    : [];
}

/** The lines of one or more "Good to know" fields as people read them, each said once. */
export function knowWords(
  values: readonly unknown[],
  numbers: readonly SaidNumber[] = [],
): string[] {
  const all = values.flatMap(knowLinesOf).map((line) => fillNumbers(knowLineWords(line), numbers));
  return [...new Set(all)];
}

/** What somebody was asked for, whatever the field holds. */
export function gearChoicesOf(value: unknown): GearChoice[] {
  const items = (value as { items?: unknown } | null | undefined)?.items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((i) => typeof i?.item === "string")
    .map((i) => ({
      item: i.item as string,
      name: typeof i.name === "string" ? i.name : "",
      must: i.must === true,
      way: (GEAR_WAYS as readonly unknown[]).includes(i.way) ? (i.way as GearWay) : null,
      price: typeof i.price === "number" && i.price > 0 ? i.price : 0,
    }));
}

/** A name inside a sentence: "Grip socks" is "grip socks", "GPS" stays. */
export function inSentence(name: string): string {
  return /^[A-Z][a-z]/.test(name) ? name.charAt(0).toLowerCase() + name.slice(1) : name;
}

/** Things in a sentence: "a", "a and b", "a, b and c". */
export function listWords(items: readonly string[]): string {
  if (items.length < 2) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** What it takes to have a thing: "bring your own, borrow for $3.00 or buy for $15.00". */
export function gearWaysWords(
  ways: readonly { way: GearWay; price: number }[],
  money: (amount: number) => string,
): string {
  const parts = ways
    .filter((w) => w.way !== "none")
    .map((w) =>
      w.way === "own"
        ? "bring your own"
        : w.price > 0
          ? `${w.way} for ${money(w.price)}`
          : `${w.way} for free`,
    );
  if (parts.length < 2) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} or ${parts[parts.length - 1]}`;
}

/**
 * What somebody still needs to get, in one line for a reminder: what they have not said, what the
 * desk has for them and what they owe for it. Never what they said they have, nor what they said
 * they will go without. Null: nothing.
 */
export function stillNeededWords(
  choices: readonly GearChoice[],
  paid: boolean,
  money: (amount: number) => string,
): string | null {
  const parts = choices.flatMap((c) => {
    const name = inSentence(c.name);
    if (c.way === "own" || c.way === "none") return [];
    if (c.way === null) return [c.must ? name : `${name} (nice to have)`];
    const got = c.way === "borrow" ? "to borrow at the desk" : "to collect at the desk";
    return [`${name} ${got}${c.price > 0 && !paid ? ` (${money(c.price)} to pay)` : ""}`];
  });
  return parts.length ? listWords(parts) : null;
}

/** A class's people in one line for its list: "3 to borrow, 1 to buy". Null: nobody needs any. */
export function gearCountWords(everyone: readonly (readonly GearChoice[])[]): string | null {
  const all = everyone.flat();
  const say = (n: number, words: string) => (n ? [`${n} ${words}`] : []);
  const parts = [
    ...say(all.filter((c) => c.way === "borrow").length, "to borrow"),
    ...say(all.filter((c) => c.way === "buy").length, "to buy"),
    ...say(everyone.filter((p) => p.some((c) => c.must && c.way === null)).length, "still to ask"),
  ];
  return parts.length ? parts.join(", ") : null;
}
