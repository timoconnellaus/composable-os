// What Settings, Guests says of the rules for bringing somebody (stage 181, ADR 2410).
import type { CoreOutput } from "@composable-os/core";

export type GuestRules = CoreOutput<"guest.settings">;
type Same = GuestRules["same"];
type Thing = Pick<GuestRules["things"][number], "may" | "same">;

/** "once", "3 times", "any number of times". */
export const timesWords = (n: number | null): string =>
  n === null ? "any number of times" : n === 1 ? "once" : `${n} times`;

export const PRICE_WORDS: Record<GuestRules["price"], string> = {
  casual: "a guest pays the casual price",
  amount: "a guest pays an amount you choose",
  none: "a guest still comes free",
  no: "nobody can bring a guest",
};

const EVERY = [
  ["month", "a month"],
  ["year", "in 12 months"],
  ["ever", "ever"],
] as const;

/** "once ever", "2 times a month and 6 times in 12 months"; null: no limit of its own. */
export function sameWords(same: Same | null): string | null {
  const said = EVERY.flatMap(([key, words]) =>
    same?.[key] ? [`${timesWords(same[key])} ${words}`] : [],
  );
  return said.length ? said.join(" and ") : null;
}

/** What a class type or a room says of guests. */
export function limitWords(thing: Thing | undefined): string {
  if (!thing) return "guests can come";
  if (!thing.may) return "no guests";
  const said = sameWords(thing.same);
  return said ? `each guest ${said}` : "guests can come";
}

export const limitKey = (thing: Thing | undefined): string => {
  if (!thing) return "yes";
  if (!thing.may) return "no";
  return sameWords(thing.same) ? JSON.stringify(thing.same) : "yes";
};

const none: Same = { month: null, year: null, ever: null };
const OFFERED: (Thing | undefined)[] = [
  undefined,
  { may: true, same: { ...none, ever: 1 } },
  { may: true, same: { ...none, year: 1 } },
  { may: true, same: { ...none, year: 3 } },
  { may: true, same: { ...none, month: 1 } },
  { may: true, same: { ...none, month: 2 } },
  { may: false, same: null },
];

/** What can be chosen for a class type or a room, with what is held now where it is another. */
export function limitChoices(
  held: Thing | undefined,
): { key: string; words: string; rule: Thing | null }[] {
  const all = OFFERED.map((rule) => ({
    key: limitKey(rule),
    words: limitWords(rule),
    rule: rule ?? null,
  }));
  const key = limitKey(held);
  return all.some((one) => one.key === key)
    ? all
    : [
        { key, words: limitWords(held), rule: held ? { may: held.may, same: held.same } : null },
        ...all,
      ];
}
