// Eight weeks of bookings and attendance, and two weeks booked ahead, through Bookings' own tools
// at a carried clock (ADR 1060): each booking made by the desk the day before its class, so the
// windows and each member's uses are the host's as they were, and each past class's list ticked
// during it: a few no-shows, then everyone else. Now and then someone cancels an hour before. One evening class next week is full with a
// waitlist. A booking the host refuses (no use left that week) is left out, as the desk is told.
import { addMinutes, type DemoStep, type Random, ref } from "@composable-os/demo-data";
import type { Member } from "./members.ts";
import { classRef, justTurnUp, type PlannedClass } from "./timetable.ts";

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
      const week = `${m.key}:${Math.floor((c.offset + 63) / 7)}`;
      const plan = m.holding?.kind === "membership" ? m.holding.plan : "pass";
      const cap = plan === "two" ? 2 : plan === "three" ? 3 : plan === "pass" ? 1 : 5;
      if ((perWeek.get(week) ?? 0) >= cap) continue;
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
      perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
    }
    const booked = want.slice(0, c.series.places);
    if (!booked.length) continue;
    const cls = classRef(c);
    // Booked by the desk the day before (now, for a class still to come): Bookings' own tool, on
    // that day's clock, spends what the member held then, or is paid at the desk.
    for (const m of booked) {
      steps.push({
        key: `booking:${c.key}:${m.n}`,
        op: "x.bookings.bookFor",
        input: {
          classId: cls,
          personId: ref(m.key),
          ...(paysAtDesk(m) ? { paidAtDesk: true } : {}),
          anyway: PAST,
        },
        ...(past ? { at: addMinutes(c.startsAt, -r.int(18 * 60, 40 * 60)) } : {}),
        makes: { object: "bookings.booking", idField: "bookingId" },
        tolerate: ["refused"],
      });
    }
    if (!past) continue;
    // Every so often someone rings the desk an hour before to call off: a late cancel.
    const calledOff = late++ % 12 === 5 ? booked[0] : undefined;
    if (calledOff) {
      steps.push({
        key: `latecancel:${c.key}:${calledOff.n}`,
        op: "x.bookings.cancelFor",
        input: { bookingId: ref(`booking:${c.key}:${calledOff.n}`) },
        at: addMinutes(c.startsAt, -60),
        tolerate: ["refused"],
      });
    }
    // During the class its list is ticked: a no-show or two marked, then everyone else.
    for (const m of booked) {
      if (!r.chance(0.07) || m === calledOff) continue;
      steps.push({
        key: `noshow:${c.key}:${m.n}`,
        op: "x.bookings.markNoShow",
        input: { bookingId: ref(`booking:${c.key}:${m.n}`) },
        at: addMinutes(c.startsAt, 10),
        tolerate: ["refused"],
      });
    }
    steps.push({
      key: `markall:${c.key}`,
      op: "x.bookings.markAll",
      input: { classId: cls },
      at: addMinutes(c.startsAt, 20),
      tolerate: ["refused"],
    });
  }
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
    });
  }
  return steps;
}
