// Six months of bookings and attendance, and two weeks booked ahead, at a carried clock (ADR 1060):
// each class's bookings made the day before it and ticked during it, a few of them no-shows, by the
// object's own rules (its places, one a person, each member's uses as they were). They are written by
// the host a class at a time (`demo.records`): thousands of runs of Bookings' tools would take the
// best part of an hour. Now and then someone cancels an hour before. One evening class next week is full with a
// waitlist. A booking the host refuses (no use left that week) is left out, as the desk is told.
import {
  addMinutes,
  DEMO_RECORDS_STEP,
  type DemoStep,
  me,
  type Random,
  ref,
} from "@composable-os/demo-data";
import type { Member } from "./members.ts";
import { classRef, HISTORY_DAYS, justTurnUp, type PlannedClass } from "./timetable.ts";

/** Whether a member holds something that covers a class on this day (days from the anchor). */
function covered(m: Member, offset: number): boolean {
  const h = m.holding;
  if (!h) return false;
  if (h.kind === "pass") return h.status === "active" && -h.from <= offset && offset < -h.from + 90;
  if (-h.from > offset) return false;
  if (h.status === "ended") return h.until !== null && offset < -h.until;
  if (h.status === "paused") return offset < -21;
  return true;
}

export function attendanceSteps(r: Random, list: Member[], classes: PlannedClass[]): DemoStep[] {
  const steps: DemoStep[] = [];
  // A week at a time: everyone booked, then whoever called off, then the lists ticked, so classes
  // that have nothing to do with each other are written side by side.
  let week: { at: number; booked: DemoStep[]; off: DemoStep[]; ticked: DemoStep[] } | null = null;
  const weekOf = (c: PlannedClass) => {
    const at = Math.floor((c.offset + HISTORY_DAYS) / 7);
    if (week?.at !== at) {
      if (week) steps.push(...week.booked, ...week.off, ...week.ticked);
      week = { at, booked: [], off: [], ticked: [] };
    }
    return week;
  };
  const perWeek = new Map<string, number>();
  const full = waitlistClass(classes);
  let late = 0;
  for (const c of classes) {
    if (c.offset > 14 || c.key === full?.key) continue;
    const past = c.offset < 0;
    if (!past && justTurnUp(c)) continue;
    const want: Member[] = [];
    for (const m of list) {
      if (!covered(m, c.offset)) continue;
      const weekly = `${m.key}:${Math.floor((c.offset + HISTORY_DAYS) / 7)}`;
      const plan = m.holding?.kind === "membership" ? m.holding.plan : "pass";
      const cap = plan === "two" ? 2 : plan === "three" ? 3 : plan === "pass" ? 1 : 5;
      if ((perWeek.get(weekly) ?? 0) >= cap) continue;
      const p =
        m.habit === "regular" && m.slots.includes(c.series.key)
          ? past
            ? 0.82
            : 0.6
          : m.habit === "drifter" && m.slots.includes(c.series.key)
            ? 0.18
            : m.habit !== "none"
              ? 0.012
              : 0;
      if (!r.chance(p)) continue;
      want.push(m);
      perWeek.set(weekly, (perWeek.get(weekly) ?? 0) + 1);
    }
    const booked = want.slice(0, c.series.places);
    if (!booked.length) continue;
    const cls = classRef(c);
    const of = (m: Member) => `booking:${c.key}:${m.n}`;
    // On the list from the day before (now, for a class still to come), paid at the desk or from
    // what they held then: written by the host itself, a class at a time.
    const these = weekOf(c);
    these.booked.push({
      key: `bookings:${c.key}`,
      together: `bookings:${these.at}`,
      op: DEMO_RECORDS_STEP,
      input: {
        object: "bookings.booking",
        create: booked.map((m) => ({
          key: of(m),
          values: {
            class: cls,
            person: ref(m.key),
            bookedBy: me,
            ...(paysAtDesk(m) ? { paidOtherwise: true } : {}),
          },
        })),
      },
      actor: "host",
      ...(past ? { at: addMinutes(c.startsAt, -r.int(18 * 60, 30 * 60)) } : {}),
    });
    if (!past) continue;
    // Every so often someone rings the desk an hour before to call off: a late cancel.
    const calledOff = late++ % 12 === 5 ? booked[0] : undefined;
    if (calledOff) {
      these.off.push({
        key: `latecancel:${c.key}:${calledOff.n}`,
        op: "x.bookings.cancelFor",
        input: { bookingId: ref(of(calledOff)) },
        at: addMinutes(c.startsAt, -60),
        tolerate: ["refused"],
      });
    }
    // During the class its list is ticked: a no-show or two marked, then everyone else.
    const there = booked.filter((m) => m !== calledOff);
    if (!there.length) continue;
    these.ticked.push({
      key: `ticked:${c.key}`,
      together: `ticked:${these.at}`,
      op: DEMO_RECORDS_STEP,
      input: {
        object: "bookings.booking",
        update: there.map((m) => ({
          id: ref(of(m)),
          values: { state: r.chance(0.07) ? "no_show" : "attended" },
        })),
      },
      actor: "host",
      at: addMinutes(c.startsAt, 20),
    });
  }
  const last = week as { booked: DemoStep[]; off: DemoStep[]; ticked: DemoStep[] } | null;
  if (last) steps.push(...last.booked, ...last.off, ...last.ticked);
  return steps;
}

/** The desk goes on past the gym's booking rules for members: a class not open to them yet. */
const PAST = {
  rules: ["not_open", "closed", "overlap", "in_row", "most_in_day", "most_at_once"],
};

/** A member with no pass to spend pays for each class at the desk. */
const paysAtDesk = (m: Member) => m.holding?.kind !== "pass";

const waitlistClass = (classes: PlannedClass[]) =>
  classes.find((c) => c.offset >= 7 && c.series.key === "pm-strength");

export function waitlistSteps(list: Member[], classes: PlannedClass[]): DemoStep[] {
  const target = waitlistClass(classes);
  if (!target) return [];
  const cls = classRef(target);
  const keen = list.filter((m) => m.habit === "regular").slice(0, target.series.places + 3);
  return keen.map((m, i) => ({
    key: `full:${target.key}:${m.n}`,
    op: "x.bookings.bookFor",
    input:
      i < target.series.places
        ? { classId: cls, personId: ref(m.key), paidAtDesk: true, anyway: PAST }
        : { classId: cls, personId: ref(m.key), waitlist: true, anyway: PAST },
    makes: { object: "bookings.booking", idField: "bookingId" },
    tolerate: ["refused"],
    // The places first, in any order; then the waitlist, one after another.
    ...(i < target.series.places ? { together: "full" } : {}),
  }));
}

/**
 * Regulars who have their class every week, set at the desk on next week's: the host books each week
 * from here on as it opens. Members with a membership or a pass that lasts.
 */
export function weeklySteps(list: Member[], classes: PlannedClass[]): DemoStep[] {
  const steps: DemoStep[] = [];
  for (const m of list) {
    if (steps.length === 12) break;
    if (m.habit !== "regular" || !covered(m, 14)) continue;
    const next = classes.find((c) => c.offset >= 7 && m.slots.includes(c.series.key));
    if (!next) continue;
    steps.push({
      key: `weekly:${m.n}`,
      op: "x.bookings.repeatSetFor",
      input: { classId: classRef(next), personId: ref(m.key) },
      makes: { object: "bookings.repeat", idField: "repeatId" },
      tolerate: ["refused"],
      together: "weekly",
    });
  }
  return steps;
}
