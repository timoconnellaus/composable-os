// Today's classes for the front desk (stage 96 step 7), from the day view the host gives
// (x.bookings.day): the rows the view (today-classes.tsx) draws. Display only: which classes the
// day lists, and who may read it, are the host's.
import { formatClock } from "@composable-os/client";
import type { DayView } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";

type DayClass = DayView["classes"][number];

/** One class's row, as the view's rows take it. */
export interface TodayRow {
  id: string;
  title: string;
  line: string;
  fact1: string;
  divider: boolean;
}

/** A group of rows under its label and count. */
export interface TodayGroup {
  id: string;
  label: string;
  count: number;
  workRows: TodayRow[];
}

/** "3:30 pm · Longevity (60+)": when it starts, in its own zone, and what it is. */
function classTitle(klass: DayClass): string {
  const name = klass.title ?? klass.classType?.name ?? "Class";
  return `${formatClock(klass.startsAt, klass.timeZone)} · ${name}`;
}

/** "7 of 12 booked", or "7 booked" for a class with no limit. */
function bookedWords(klass: DayClass): string {
  return Number.isFinite(klass.places)
    ? `${klass.booked} of ${klass.places} booked` /* TODO-words */
    : `${klass.booked} booked` /* TODO-words */;
}

function rowsOf(classes: DayClass[]): TodayRow[] {
  return classes.map((klass, i) => ({
    id: klass.id,
    title: classTitle(klass),
    // The location only while there is more than one (the host sends none with one).
    line: [klass.staffMember, klass.location?.name].filter(Boolean).join(" · "),
    fact1: bookedWords(klass),
    divider: i > 0,
  }));
}

/** The classes on today that are not cancelled, split into still to run and ended. */
function split(classes: DayClass[], now: number) {
  const on = classes.filter((c) => c.state !== "cancelled");
  const ended = (c: DayClass) => Date.parse(c.endsAt ?? c.startsAt ?? "") <= now;
  return { toRun: on.filter((c) => !ended(c)), done: on.filter(ended) };
}

/**
 * Today's classes still to run, for the owner. (The owner's Today also lists the week's classes
 * that are full or nearly empty: which those are is for the host to say, and it does not yet.)
 */
export function ownerGroups(classes: DayClass[], now: number): TodayGroup[] {
  const { toRun } = split(classes, now);
  return toRun.length
    ? [
        {
          id: "toRun",
          label: t("gym.today.stillToRunToday"),
          count: toRun.length,
          workRows: rowsOf(toRun),
        },
      ]
    : [];
}

/**
 * Today's classes still to run and done, for the front desk: a class is done once it has ended;
 * a cancelled class is on neither list.
 */
export function deskGroups(classes: DayClass[], now: number): TodayGroup[] {
  const { toRun, done } = split(classes, now);
  const groups: TodayGroup[] = [];
  if (toRun.length)
    groups.push({
      id: "toRun",
      label: t("gym.today.stillToRun"),
      count: toRun.length,
      workRows: rowsOf(toRun),
    });
  if (done.length)
    groups.push({
      id: "done",
      label: t("gym.today.done"),
      count: done.length,
      workRows: rowsOf(done),
    });
  return groups;
}
