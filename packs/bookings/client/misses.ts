// Late cancels and no-shows in words (stage 164): what each came to, for the desk, and the
// member's own count for the year. The host works all of it out; this only says it.
import { formatClock, formatDay, formatMajor } from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import { t } from "../messages/en.ts";
import type { missed, myMisses } from "../misses.ts";
import type { Miss } from "../misses-read.ts";

export type { Miss } from "../misses-read.ts";
export type MissedList = z.output<(typeof missed)["output"]>;
export type MissedItem = MissedList["items"][number];
export type MyMisses = z.output<(typeof myMisses)["output"]>;

type MessageKey = Parameters<typeof t>[0];

/** What was missed, and when: "Mobility, Tue 2 Feb, 9:30 am". */
export function missedClass(
  item: Pick<MissedItem, "classTitle" | "startsAt" | "timeZone">,
): string {
  const title = item.classTitle ?? "Class";
  if (!item.startsAt) return title;
  const day = formatDay(item.startsAt, { zone: item.timeZone, weekday: "short", year: false });
  return `${title}, ${day}, ${formatClock(item.startsAt, item.timeZone)}`;
}

export const missKind = (miss: Miss): string =>
  t(miss.kind === "no_show" ? "gym.misses.noShow" : "gym.misses.late");

const WHY: Record<NonNullable<Miss["why"]>, MessageKey> = {
  waitlist: "gym.misses.why.waitlist",
  taken: "gym.misses.why.taken",
  changed: "gym.misses.why.changed",
  rebooked: "gym.misses.why.rebooked",
};

/** What one came to: "$20.00" and "Class used", "No charge" and "Free one". */
export function missCame(miss: Miss, currency: string | null): { cost: string; line: string } {
  const none = t("gym.misses.noCharge");
  const used = miss.credit
    ? t("gym.misses.credit", { amount: formatMajor(miss.credit, currency) })
    : t("gym.misses.used");
  const fee = miss.fee ? formatMajor(miss.fee, currency) : none;
  switch (miss.outcome) {
    case "let_off":
      return { cost: t("gym.misses.letOff"), line: miss.reason ?? t("gym.misses.nothing") };
    case "free":
      return { cost: none, line: t("gym.misses.free") };
    case "none":
      return { cost: none, line: t(miss.why ? WHY[miss.why] : "gym.misses.notCounted") };
    case "due":
      return { cost: fee, line: t("gym.misses.due") };
    default:
      return { cost: fee, line: used };
  }
}

/** Whether staff can still let them off: not one that cost and counted for nothing. */
export const canLetOff = (miss: Miss): boolean =>
  miss.outcome !== "let_off" && miss.outcome !== "none";

/** What was given back, in the words the desk reads after: "Marcus let off. No fee, …". */
export function letOffSays(
  name: string,
  done: { fee: number | null; classBack: boolean; canBook: boolean },
): string {
  return [
    t(done.fee ? "gym.misses.done.fee" : "gym.misses.done", { name }),
    done.classBack ? t("gym.misses.done.class") : null,
    done.canBook ? t("gym.misses.done.canBook") : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * The member's own count: "1 of 2 free late cancels used this year", and how many they have missed
 * lately where too many stops them booking ahead. Nothing where the business has neither.
 */
export function myMissLines(mine: MyMisses | undefined): string[] {
  if (!mine) return [];
  const { late, missed, tooMany } = mine;
  const free = (one: NonNullable<MyMisses["late"]>, key: MessageKey) =>
    t(key, { used: String(Math.min(one.used, one.allowed)), allowed: String(one.allowed) });
  return [
    // Counted together, there is one number for both.
    late && free(late, missed ? "gym.misses.mine.late" : "gym.misses.mine.both"),
    missed && free(missed, "gym.misses.mine.missed"),
    tooMany &&
      t("gym.misses.mine.tooMany", {
        count: String(tooMany.count),
        days: String(tooMany.days),
        most: String(tooMany.most),
        stop: String(tooMany.stopDays),
      }),
  ].filter((line): line is string => Boolean(line));
}
