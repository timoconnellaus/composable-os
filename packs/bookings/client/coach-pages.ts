// A page about each coach (stage 186) for a screen: the words that say what they teach and when.
// As the rest of this entry it holds no rule: who has a page, what it shows and when they are free
// are the host's answers.
import { formatClock } from "@composable-os/client";
import { t } from "../messages/en.ts";
import type { BookingsOperations } from "./index.ts";
import { startsLabel } from "./index.ts";

export type Coach = BookingsOperations["x.bookings.coaches"]["output"]["coaches"][number];
export type CoachPage = NonNullable<BookingsOperations["x.bookings.coachPage"]["output"]["page"]>;
export type CoachTeaches = CoachPage["teaches"][number];
export type CoachWordsPage = BookingsOperations["x.bookings.coachWords"]["output"]["page"];

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Weekdays as a sentence has them (1 is Monday): "Mon to Fri", "Tue and Thu", "Every day". */
export function weekdaysInWords(weekdays: readonly number[]): string {
  if (weekdays.length === 7) return t("gym.coachPage.everyDay");
  const names = weekdays.map((day) => DAYS[day - 1] ?? "");
  const [first, last] = [names[0] ?? "", names[names.length - 1] ?? ""];
  const inARow = weekdays.every((day, i) => i === 0 || day === (weekdays[i - 1] ?? 0) + 1);
  if (names.length > 2 && inARow) return t("gym.coachPage.daysTo", { first, last });
  if (names.length < 2) return first;
  return t("gym.coachPage.daysAnd", { days: names.slice(0, -1).join(", "), last });
}

/** "Mon to Fri, 6:00 am": when they take a kind of class; the first two times, then "and more". */
export function teachesLine(teaches: Pick<CoachTeaches, "slots">): string {
  const said = teaches.slots
    .slice(0, 2)
    .map(
      (slot) =>
        `${weekdaysInWords(slot.weekdays)}, ${formatClock(`2026-01-01T${slot.time}:00Z`, "UTC")}`,
    );
  if (teaches.slots.length > 2) said.push(t("gym.coachPage.more"));
  return said.join(" · ");
}

/** "Tomorrow 6:00 am": when their next class starts, at the start of a line. */
export function comingLabel(klass: CoachPage["next"][number]): string {
  const said = startsLabel(klass);
  return said.charAt(0).toUpperCase() + said.slice(1);
}

/** "MP": who they are while there is no photo. */
export const initialsOf = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

/** "Mei": what a button calls them. */
export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/** Where a coach's page is opened from: a class, a one to one, the list of everyone. */
export interface CoachPageAt {
  id: string;
  /** Where the way back goes: the class's name. */
  back: string;
  onBack: () => void;
  /** Opens one of their classes, where the screen it was opened from can. */
  onClass?: (klass: CoachPage["next"][number]) => void;
}
