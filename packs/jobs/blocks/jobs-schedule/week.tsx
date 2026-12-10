// Week by person (stage 96 step 3): the working week, Monday to Friday, one row a person on the
// roster's crew places, each day their visits in time order; on a phone, one day at a time, chosen
// above. The page is generated from the design (week-view.tsx).
//
// Who goes where is the roster's: each visit is its crew's places on it (shifts of jobs.assignment,
// ADR 0621), read through Rostering's week. Opening a visit from its chip, and choosing who goes on
// a visit with a time agreed (assignCrew, removeCrew), wait for the design to give the chips and
// the rows a press; someone off sick is the Move a visit sheet's.

import { addDays, formatClockRange, formatDay, plural, weekOf } from "@composable-os/client";
import { type Run, runsOfDay, type ScheduleShift } from "@composable-os/pack-jobs/client";
import { type RosteringHooks, rosterRefusal } from "@composable-os/pack-rostering/client";
import { useState } from "react";
import { FieldError } from "../ui-field/field.tsx";
import { WeekByPersonView } from "./week-view.tsx";

type Hooks = Pick<RosteringHooks, "useMe" | "useWeek">;
type Shift = ScheduleShift & { object: string; kind: { name: string } | null };
type Chip = { id: string; time: string; what: string; where: string; state: "default" | "done" };

/** The working days of the week a date is in: Monday to Friday. */
export function workingDays(date: string): string[] {
  const monday = weekOf(date);
  return [0, 1, 2, 3, 4].map((i) => addDays(monday, i));
}

/** A person on the week: their name, the kinds of work they go to, and each day's visits. */
export interface PersonWeek {
  account: string;
  name: string;
  kinds: string;
  days: Chip[][];
}

/** The week by person, from each day's runs (one a person), people in order of first seen. */
export function peopleOfWeek(runsByDay: Run[][], zone: string, now: string | null): PersonWeek[] {
  const people = new Map<string, PersonWeek & { kindSet: Set<string> }>();
  runsByDay.forEach((runs, day) => {
    for (const run of runs) {
      const person = run.crew[0];
      if (!person) continue;
      let week = people.get(person.account);
      if (!week) {
        week = {
          account: person.account,
          name: person.name,
          kinds: "",
          kindSet: new Set(),
          days: runsByDay.map(() => []),
        };
        people.set(person.account, week);
      }
      for (const visit of run.visits) {
        if (visit.kind) week.kindSet.add(visit.kind);
        const done = now !== null && visit.endsAt !== null && visit.endsAt <= now;
        week.days[day]?.push({
          id: visit.key,
          time: formatClockRange(visit.startsAt, visit.endsAt, zone),
          what: visit.title,
          where: visit.place ?? "",
          state: done ? "done" : "default",
        });
      }
    }
  });
  return [...people.values()].map(({ kindSet, ...week }) => ({
    ...week,
    kinds: [...kindSet].join(", "),
  }));
}

/** The week by person, from the roster. */
export function ScheduleWeek({
  rostering,
  from,
  onBook,
  onArrange,
}: {
  rostering: Hooks;
  /** A date in the week to open on; this week in the business's zone by default. */
  from?: string;
  /** Book a visit (the Book a visit sheet). */
  onBook?: () => void;
  /** No visits this week: open the visits to arrange. */
  onArrange?: () => void;
}) {
  const me = rostering.useMe();
  const [picked, setPicked] = useState<string | null>(from ?? null);
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const date = picked ?? me.data?.today ?? "";
  const days = date ? workingDays(date) : [];
  const week = rostering.useWeek(
    { from: days[0] ?? date, to: days[days.length - 1] ?? date },
    date !== "",
  );
  if (me.isPending) return <p aria-busy="true">Loading the week…</p>;
  if (me.error || !me.data) return <FieldError>{rosterRefusal(me.error).message}</FieldError>;
  if (week.error) return <FieldError>{rosterRefusal(week.error).message}</FieldError>;
  const zone = week.data?.zone ?? me.data.zone;
  const today = me.data.today;
  const roster = week.data as { shifts: Shift[]; zone: string } | undefined;
  const runsByDay = days.map((day) => (roster ? runsOfDay(roster, day) : []));
  const people = peopleOfWeek(runsByDay, zone, new Date().toISOString());
  const shownDay = days.includes(chosenDay ?? "")
    ? (chosenDay as string)
    : (days.find((d) => d === today) ?? days[0] ?? "");
  const shownAt = days.indexOf(shownDay);
  const dayName = (day: string) => formatDay(day, { weekday: "short", year: false });
  const onPhone = people.map((p) => ({
    id: p.account,
    line: p.kinds,
    name: p.name,
    visitChips: p.days[shownAt] ?? [],
  }));
  const last = onPhone[onPhone.length - 1];
  const book = onBook ? { onClick: onBook } : { disabled: true };
  return (
    <WeekByPersonView
      none={people.length === 0}
      title={`Week of ${formatDay(days[0] ?? date, { weekday: "long", month: "long", year: false })}`}
      previousPress={{ onClick: () => setPicked(addDays(days[0] ?? date, -7)) }}
      nextPress={{ onClick: () => setPicked(addDays(days[0] ?? date, 7)) }}
      bookVisitPress={book}
      buttonPress={{ ...book, "aria-label": "Book a visit" }}
      actionPress={onArrange ? { onClick: onArrange } : { disabled: true }}
      dayHeads={days.map((day, i) => ({
        id: day,
        day: dayName(day),
        dayLoad: plural(
          new Set((runsByDay[i] ?? []).flatMap((run) => run.visits.map((v) => v.key))).size,
          "visit",
        ),
        today: day === today,
      }))}
      crewWeeks={people.map((p) => ({
        id: p.account,
        line: p.kinds,
        name: p.name,
        weekDays: p.days.map((chips, i) => ({ id: days[i] ?? String(i), visitChips: chips })),
      }))}
      toggleGroupItems={days.map((day) => ({
        id: day,
        day: dayName(day),
        pressed: day === shownDay,
        toggleGroupItemPress: { onClick: () => setChosenDay(day) },
      }))}
      // The phone's last person is its own row (no line under it).
      crewWeeks2={onPhone.slice(0, -1)}
      line4={last?.line ?? ""}
      name4={last?.name ?? ""}
      visitChips17={last?.visitChips ?? []}
      // A visit open, choosing who goes and someone off sick wait for the design's presses.
      visitChips3={[]}
      visitChips4={[]}
      line3=""
      name3=""
      visitChips12={[]}
      crewWeeks3={[]}
      crewWeeks4={[]}
      crewWeeks5={[]}
      toggleGroupItems2={[]}
      title2=""
      description=""
      window=""
      crew=""
      lengthAndLicence=""
      phone=""
      name5=""
      timelineEntries={[]}
    />
  );
}
