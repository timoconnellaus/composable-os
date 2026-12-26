// What the doors gatekeeper takes, checked before a company's module sees it.
import type { PersonEntry } from "./types.js";

const ENTRIES_MAX = 200;
/** More than one person is ever given (20 cards and a code), or two people merged have between them. */
const KEYS_MAX = 100;
const DOORS_MAX = 200;
/** Two weeks of opening and closing several times a day. */
const TIMES_MAX = 200;

/** The host's ids and the companies': short, and nothing that could be more than an id. */
const ID = /^[\w.:-]{1,120}$/;

export function idIn(value: unknown, what: string): string {
  if (typeof value !== "string" || !ID.test(value)) throw new Error(`Not ${what}`);
  return value;
}

/** How far the events were read, in the company's own words: whatever they are, only so long. */
export function placeIn(value: unknown): string {
  if (typeof value !== "string" || value.length > 2000) throw new Error("Not a place in the list");
  return value;
}

const momentIn = (value: unknown): number => {
  const at = typeof value === "string" ? Date.parse(value) : Number.NaN;
  if (Number.isNaN(at)) throw new Error("Not a time");
  return at;
};

const listIn = (value: unknown, most: number, what: string): unknown[] => {
  if (!Array.isArray(value) || value.length > most) throw new Error(`Not a list of ${what}`);
  return value;
};

const kindIn = (value: unknown): "card" | "code" => {
  if (value !== "card" && value !== "code") throw new Error("Not a kind of key");
  return value;
};

/** What a keypad or a reader takes. The number is in no error. */
export function valueIn(value: unknown): string {
  if (typeof value !== "string" || !/^[0-9A-Z]{3,64}$/.test(value)) {
    throw new Error("Not a card's, fob's or code's number");
  }
  return value;
}

export function entriesIn(value: unknown): PersonEntry[] {
  return listIn(value, ENTRIES_MAX, "people").map((raw) => {
    const one = (raw ?? {}) as Record<string, unknown>;
    if (!Number.isSafeInteger(one.rev)) throw new Error("Not a count");
    return {
      person: idIn(one.person, "a person's id"),
      rev: one.rev as number,
      keys: listIn(one.keys, KEYS_MAX, "keys").map((k) => {
        const key = (k ?? {}) as Record<string, unknown>;
        return { id: idIn(key.id, "a key's id"), kind: kindIn(key.kind) };
      }),
      doors: listIn(one.doors, DOORS_MAX, "doors").map((d) => {
        const door = (d ?? {}) as Record<string, unknown>;
        return {
          door: idIn(door.door, "a door"),
          kinds: listIn(door.kinds, 2, "kinds").map(kindIn),
          times: listIn(door.times, TIMES_MAX, "times").map((t) => {
            const time = (t ?? {}) as Record<string, unknown>;
            if (momentIn(time.until) <= momentIn(time.from)) {
              throw new Error("A time ends before it starts");
            }
            return { from: String(time.from), until: String(time.until) };
          }),
        };
      }),
    };
  });
}
