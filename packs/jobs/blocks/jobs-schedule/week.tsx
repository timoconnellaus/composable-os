// The week by crew (stage 96 step 3; by crew since stage 104 step 7, ADR 1381): the working week,
// Monday to Friday, one row a crew (the people who usually go out together) and one a person on no
// crew, each day their visits in time order; on a phone, one day at a time, chosen above. The page
// is generated from the design (week-view.tsx).
//
// Who goes where is the roster's: each visit is its crew's places on it (shifts of jobs.assignment,
// ADR 0621), read through Rostering's week. A visit pressed opens beside the week, with its time,
// crew and customer, and Move a visit from there. A visit with a time agreed and nobody on it yet is
// given its crew here: the page says which visit, and a row pressed puts its people on it
// (assignCrew, each person). A visit booked for a whole day says "All day", and which day of its
// booking it is ("day 2 of 5"); one bar across those days needs a bar in the shared week grid, which
// is not drawn yet.
// The client's phone, the visit's history and someone off sick (the Move sheet's) are not drawn.

import { addDays, formatClockRange, formatDay, plural, weekOf } from "@composable-os/client";
import {
  awayWords,
  type CrewRow,
  crewPeople,
  crewsOf,
  crewsOfWeek,
  type DayVisit,
  dayBars,
  type JobsHooks,
  type Run,
  runsOfDay,
  type ScheduleShift,
  visitAt,
  visitIsDone,
  visitOf,
  workingDaysFrom,
} from "@composable-os/pack-jobs/client";
import { type RosteringHooks, rosterRefusal } from "@composable-os/pack-rostering/client";
import { useEffect, useState } from "react";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { type Moved, MoveVisit, type MovingVisit } from "./move.tsx";
import { WeekByPersonView } from "./week-view.tsx";

type Hooks = Pick<RosteringHooks, "useMe" | "useWeek"> &
  // With the people, a crew's line names everyone on it, booked this week or not.
  Partial<Pick<RosteringHooks, "usePeople">>;
type Jobs = Pick<
  JobsHooks,
  | "useVisits"
  | "useMoveVisit"
  | "useMoveTimes"
  | "useJobSummary"
  | "useAssignCrew"
  | "useRemoveCrew"
> &
  // The crews are the rows; a client without them (an older app) has one row a person.
  // With the crews' days, a day's box says who of the crew does not work it.
  Partial<Pick<JobsHooks, "useCrews" | "useCrewMembers" | "useAssignCrewTeam" | "useCrewDays">>;
type Shift = ScheduleShift & { object: string; kind: { name: string } | null };
type Press = { onClick: () => void; role: "button"; tabIndex: 0 };
type Chip = {
  id: string;
  time: string;
  what: string;
  where: string;
  state: "default" | "done" | "selected" | "away";
  visitChipPress?: Press;
};

/** A press on a part drawn as a box: a button to a screen reader and the keyboard. */
const press = (onClick: () => void): Press => ({ onClick, role: "button", tabIndex: 0 });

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
  days: DayVisit[][];
}

/** The week by person, from each day's runs (one a person), people in order of first seen. */
export function peopleOfWeek(runsByDay: Run[][]): PersonWeek[] {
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
        week.days[day]?.push(visit);
      }
    }
  });
  return [...people.values()].map(({ kindSet, ...week }) => ({
    ...week,
    kinds: [...kindSet].join(", "),
  }));
}

/** A visit with a time agreed and nobody on it yet, to give its crew. */
export interface Choosing {
  visitId: string;
  /** Whom the visit is for, in the page's note. */
  customer: string;
  /** Where and for whom, under the page's note. */
  line: string;
}

/** The week by person, from the roster. */
export function ScheduleWeek({
  rostering,
  jobs,
  from,
  turn,
  choosing,
  onBook,
  onArrange,
  onOpenJob,
  onMoved,
  onChosen,
  onCancelChoosing,
}: {
  rostering: Hooks;
  /** With the Jobs hooks, a visit pressed opens beside the week, and a person can be put on one. */
  jobs?: Jobs;
  /** A date in the week to open on; this week in the business's zone by default. */
  from?: string;
  /** Counts what the page did to the week (a booking, an undo): the week is read again on each. */
  turn?: number;
  /** A visit to give its crew: a person pressed goes on it. */
  choosing?: Choosing | null;
  /** Book a visit (the Book a visit sheet). */
  onBook?: () => void;
  /** No visits this week: open the visits to arrange. */
  onArrange?: () => void;
  /** Open a visit's job (its work order). */
  onOpenJob?: (jobId: string) => void;
  /** A visit moved in the sheet: the page says so, with its undo. */
  onMoved?: (moved: Moved) => void;
  /** Someone was put on the visit being given its crew. */
  onChosen?: (visitId: string, staffId: string) => void;
  /** Stop giving a visit its crew. */
  onCancelChoosing?: () => void;
}) {
  const me = rostering.useMe();
  const [picked, setPicked] = useState<string | null>(from ?? null);
  const [chosenDay, setChosenDay] = useState<string | null>(null);
  const [opened, setOpened] = useState<DayVisit | null>(null);
  const [moving, setMoving] = useState<MovingVisit | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const date = picked ?? me.data?.today ?? "";
  const days = date ? workingDays(date) : [];
  const first = days[0] ?? date;
  const last = days[days.length - 1] ?? date;
  const week = rostering.useWeek({ from: first, to: last }, date !== "");
  const zoneNow = week.data?.zone ?? me.data?.zone ?? "UTC";
  const visits = jobs?.useVisits(
    { from: first, to: last ? addDays(last, 1) : last, zone: zoneNow },
    date !== "",
  );
  const readAgain = () => {
    void week.refetch?.();
    void visits?.refetch?.();
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again when the page says so, not when the queries change
  useEffect(() => {
    if (turn) readAgain();
  }, [turn]);
  const listed = (visits?.data?.items ?? []).map(visitOf);
  const openVisit = opened ? visitAt(opened, listed) : null;
  const summary = jobs?.useJobSummary(openVisit?.job ?? null);
  const teams = jobs?.useCrews?.();
  const members = jobs?.useCrewMembers?.();
  const staff = rostering.usePeople?.();
  // Who of each crew does not work each day of the week: the host says, from their usual hours.
  const working = jobs?.useCrewDays?.(
    (teams?.data?.items ?? []).map((team) => team.id),
    workingDaysFrom(first, days.length, zoneNow).map((day) => day.starts),
    zoneNow,
    date !== "",
  );
  const assign = jobs?.useAssignCrew();
  const assignTeam = jobs?.useAssignCrewTeam?.();
  const remove = jobs?.useRemoveCrew();
  if (me.isPending) return <PageSkeleton shape="calendar" label="the week" />;
  if (me.error || !me.data) return <FieldError>{rosterRefusal(me.error).message}</FieldError>;
  if (week.error) return <FieldError>{rosterRefusal(week.error).message}</FieldError>;
  const zone = week.data?.zone ?? me.data.zone;
  const today = me.data.today;
  const now = new Date().toISOString();
  const roster = week.data as { shifts: Shift[]; zone: string } | undefined;
  const runsByDay = days.map((day) => (roster ? runsOfDay(roster, day) : []));
  const crews = crewsOf(teams?.data?.items ?? [], members?.data?.items ?? []);
  const kinds = new Map(peopleOfWeek(runsByDay).map((p) => [p.account, p.kinds]));
  const names = new Map((staff?.data?.people ?? []).map((p) => [p.account, p.name]));
  const people = crewsOfWeek(runsByDay, crews, names);
  const awayOf = new Map((working?.data?.crews ?? []).map((crew) => [crew.crewTeamId, crew.days]));
  /** The box that says who of a crew does not work a day; none when everyone does. */
  const away = (p: CrewRow, at: number): Chip[] => {
    const who = p.crewId ? awayWords(awayOf.get(p.crewId)?.[at], p.people) : "";
    return who
      ? [
          {
            id: `${p.key}:${days[at]}:away`,
            time: "Not working",
            what: who,
            where: "",
            state: "away",
          },
        ]
      : [];
  };
  const shownDay = days.includes(chosenDay ?? "")
    ? (chosenDay as string)
    : (days.find((d) => d === today) ?? first);
  const shownAt = days.indexOf(shownDay);
  // A job booked for whole days says which of its days each is; the bar across them is not drawn.
  const dayOfBar = new Map<string, string>();
  for (const bar of dayBars(listed, days, zone)) {
    bar.visits.forEach((v, i) => {
      dayOfBar.set(
        v.id,
        bar.visits.length > 1 ? `All day · day ${i + 1} of ${bar.visits.length}` : "All day",
      );
    });
  }
  const wholeDayWords = (visit: DayVisit) => {
    const found = visitAt(visit, listed);
    return found ? (dayOfBar.get(found.id) ?? null) : null;
  };
  const dayName = (day: string) => formatDay(day, { weekday: "short", year: false });
  const chip = (visit: DayVisit): Chip => ({
    id: visit.key,
    time: wholeDayWords(visit) ?? formatClockRange(visit.startsAt, visit.endsAt, zone),
    what: visit.title,
    where: visit.place ?? "",
    state:
      opened?.key === visit.key
        ? "selected"
        : visitIsDone(visitAt(visit, listed), visit.endsAt, now)
          ? "done"
          : "default",
    ...(jobs ? { visitChipPress: press(() => setOpened(visit)) } : {}),
  });
  // The whole row goes on the visit: a crew's usual people, or the one person.
  const choose = async (staffIds: string[], crewId?: string | null) => {
    const [first] = staffIds;
    if (!choosing || !assign || !first) return;
    setRefusal(null);
    try {
      // A crew goes on through the host, which leaves off who does not work that day and puts
      // on all of the rest or none.
      if (crewId && assignTeam) {
        await assignTeam.mutateAsync({ visitId: choosing.visitId, crewTeamId: crewId });
      } else {
        for (const staffId of staffIds) {
          await assign.mutateAsync({ visitId: choosing.visitId, staffId });
        }
      }
      week.refetch?.();
      onChosen?.(choosing.visitId, first);
    } catch (error) {
      setRefusal(rosterRefusal(error).message);
    }
  };
  // The sheet has a crew card for each person on the visit: Remove takes that person off it (their
  // crew place is cancelled), and the sheet closes, the week drawn again without them.
  const takeOff = async (placeId: string) => {
    if (!remove) return;
    setRefusal(null);
    try {
      await remove.mutateAsync({ placeId });
      week.refetch?.();
      setOpened(null);
    } catch (error) {
      setRefusal(rosterRefusal(error).message);
    }
  };
  const row = (p: CrewRow) => ({
    id: p.key,
    // Under a crew's name, who is on it; under a person's, the kinds of work they go to.
    line: p.crewId ? crewPeople(p) : (kinds.get(p.key) ?? ""),
    name: p.name,
    ...(choosing && assign && p.people.length
      ? {
          personBandPress: press(
            () =>
              void choose(
                p.people.map((m) => m.account),
                p.crewId,
              ),
          ),
        }
      : {}),
  });
  const desk = people.map((p) => ({
    ...row(p),
    weekDays: p.days.map((visits, i) => ({
      id: days[i] ?? String(i),
      visitChips: [...away(p, i), ...visits.map(chip)],
    })),
  }));
  const phone = people.map((p) => ({
    ...row(p),
    visitChips: [...away(p, shownAt), ...(p.days[shownAt] ?? []).map(chip)],
  }));
  // On a phone the last row is drawn apart (no line under it).
  const lastRow = phone[phone.length - 1];
  const book = onBook ? { onClick: onBook } : { disabled: true };
  const open = opened !== null && jobs !== undefined;
  const minutes =
    opened?.endsAt && opened.startsAt
      ? Math.round((Date.parse(opened.endsAt) - Date.parse(opened.startsAt)) / 60_000)
      : null;
  return (
    <>
      {jobs && (
        <MoveVisit
          jobs={jobs}
          visit={moving}
          open={moving !== null}
          onOpenChange={(o) => !o && setMoving(null)}
          onMoved={(to) => {
            // The visit's sheet, opened at the old time, closes with the move: the page's note of
            // the move, with its Undo, is behind it.
            setOpened(null);
            onMoved?.(to);
          }}
        />
      )}
      {refusal && <FieldError>{refusal}</FieldError>}
      <WeekByPersonView
        none={people.length === 0 && !choosing}
        open={open && !choosing}
        choosing={Boolean(choosing)}
        customer={choosing?.customer ?? ""}
        title={`Week of ${formatDay(first, { weekday: "long", month: "long", year: false })}`}
        // The phone's page header says the week short.
        title3={`Week of ${formatDay(first, { year: false })}`}
        previousPress={{ onClick: () => setPicked(addDays(first, -7)) }}
        nextPress={{ onClick: () => setPicked(addDays(first, 7)) }}
        bookVisitPress={book}
        buttonPress={{ ...book, "aria-label": "Book a visit" }}
        actionPress={onArrange ? { onClick: onArrange } : { disabled: true }}
        cancelPress={onCancelChoosing ? { onClick: onCancelChoosing } : { disabled: true }}
        description={
          choosing
            ? choosing.line
            : [opened?.place, summary?.data?.title].filter(Boolean).join(" · ")
        }
        dayHeads={days.map((day, i) => ({
          id: day,
          day: dayName(day),
          dayLoad: plural(
            new Set((runsByDay[i] ?? []).flatMap((run) => run.visits.map((v) => v.key))).size,
            "visit",
          ),
          today: day === today,
        }))}
        crewWeeks={desk}
        crewWeeks4={desk}
        crewWeeks6={desk}
        timeZone={zone}
        toggleGroupItems={days.map((day) => ({
          id: day,
          day: dayName(day),
          pressed: day === shownDay,
          toggleGroupItemPress: { onClick: () => setChosenDay(day) },
        }))}
        crewWeeks2={phone.slice(0, -1)}
        crewWeeks5={phone.slice(0, -1)}
        crewWeeks3={phone.slice(0, -1)}
        line4={lastRow?.line ?? ""}
        name4={lastRow?.name ?? ""}
        personBandPress4={lastRow?.personBandPress}
        // This one place draws every box as a visit, so the "Not working" box is left out of it.
        visitChips15={(lastRow?.visitChips ?? []).filter((c) => c.state !== "away")}
        visitChips22={lastRow?.visitChips ?? []}
        visitChips17={lastRow?.visitChips ?? []}
        title2={opened?.title ?? ""}
        window={
          openVisit?.arrivalWindow ??
          (opened
            ? `${formatDay(opened.startsAt, { zone, weekday: "short", year: false })}, ${formatClockRange(opened.startsAt, opened.endsAt, zone)}`
            : "")
        }
        partyCards={(opened?.crew ?? []).map((c) => ({
          id: c.placeId,
          crewName: c.name,
          // A van is not in the roster yet.
          van: "",
          removeCrewPress: remove
            ? { onClick: () => void takeOff(c.placeId), disabled: remove.isPending }
            : { disabled: true },
        }))}
        lengthAndLicence={[minutes !== null ? plural(minutes, "min") : "", opened?.kind]
          .filter(Boolean)
          .join(" · ")}
        name5={summary?.data?.customer ?? ""}
        partyRole={"Tenant" /* TODO-words: the party's role is not in the job's summary yet */}
        // The client's phone is not in the job's summary: texting and calling wait for it.
        phone=""
        textPress={{ disabled: true }}
        callPress={{ disabled: true }}
        timelineEntries={[]}
        movePress={
          openVisit?.starts && openVisit.ends && opened
            ? {
                onClick: () =>
                  setMoving({
                    id: openVisit.id,
                    title: opened.title,
                    place: opened.place,
                    startsAt: openVisit.starts as string,
                    endsAt: openVisit.ends as string,
                    zone,
                    arrivalWindow: openVisit.arrivalWindow,
                  }),
              }
            : { disabled: true }
        }
        openJobPress={
          openVisit?.job && onOpenJob
            ? { onClick: () => onOpenJob(openVisit.job as string) }
            : { disabled: true }
        }
        itemSheetOnOpenChange={(o) => !o && setOpened(null)}
      />
    </>
  );
}
