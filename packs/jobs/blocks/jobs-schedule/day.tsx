// The day by crew (stage 96 step 3; by crew since stage 104 step 7, ADR 1381): the day's visits in
// one column per crew on them (and per person on no crew), placed by the clock, with the hours down
// the side and a line at now. On a phone, one crew's day at a time, chosen above. A column is
// headed with the crew's name and who is on its visits that day.
// The page is generated from the design (day-view.tsx); the day itself is drawn here, by hand from
// the design's draft, as it places visits by time.
//
// Who goes where is the roster's: each visit is its crew's places on it (shifts of jobs.assignment,
// ADR 0621), read through Rostering's week for the day. The runs between visits (drives, breaks,
// the order to go in) are planned by a later stage (Plan the day waits), so none is drawn.

import {
  addDays,
  clockIn,
  formatClock,
  formatClockRange,
  formatMinuteOfDay,
  momentAt,
} from "@composable-os/client";
import {
  awayLine,
  type CrewRun,
  crewRunsOfDay,
  crewsOf,
  type DayVisit,
  type JobsHooks,
  type Run,
  runsOfDay,
  type ScheduleShift,
  type Visit,
  visitAt,
  visitIsDone,
  visitOf,
} from "@composable-os/pack-jobs/client";
import { type RosteringHooks, rosterRefusal } from "@composable-os/pack-rostering/client";
import { useEffect, useState } from "react";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { HourRow, NowLine, RunHead, VisitBlock } from "../ui-schedule/schedule.tsx";
import { DayByPersonView } from "./day-view.tsx";
import { type Moved, MoveVisit, type MovingVisit } from "./move.tsx";

type Hooks = Pick<RosteringHooks, "useMe" | "useWeek"> &
  // With the people, a crew's column names who of it is not working, on a visit or not.
  Partial<Pick<RosteringHooks, "usePeople">>;
type Shift = ScheduleShift & { object: string; kind: { name: string } | null };

/** An hour's height on the day, in pixels (the design's: 84). */
const HOUR = 84;
/** The least height that holds a block's three lines; a shorter visit leaves the third out. */
const THREE_LINES = 55;

const minuteOf = (iso: string | null, zone: string) => {
  const c = clockIn(iso, zone);
  return c ? c.hour * 60 + c.minute : null;
};

/** The hours the day shows: the visits', and at least 7 am to 3 pm. */
export function hoursOf(runs: Run[], zone: string): { first: number; last: number } {
  let first = 7;
  let last = 15;
  for (const run of runs)
    for (const v of run.visits) {
      const s = minuteOf(v.startsAt, zone);
      const e = minuteOf(v.endsAt, zone) ?? (s === null ? null : s + 60);
      if (s !== null) first = Math.min(first, Math.floor(s / 60));
      if (e !== null) last = Math.max(last, Math.ceil(e / 60));
    }
  return { first, last };
}

/** A visit as its block shows it: when and where, the job, its window and kind of work. */
function blockOf(visit: DayVisit, zone: string, now: string | null, record?: Visit | null) {
  // What the crew marked done is drawn done; a booking with no visit record goes by the clock.
  // Who is on site now, and how late, is not drawn yet: the block's own "now" state, with its
  // note, waits for that.
  const done = visitIsDone(record, visit.endsAt, now);
  const at = formatClock(visit.startsAt, zone);
  return {
    state: done ? ("done" as const) : ("default" as const),
    title: visit.place ? `${at} · ${visit.place}` : at,
    line: visit.title,
    fact: [formatClockRange(visit.startsAt, visit.endsAt, zone), visit.kind]
      .filter(Boolean)
      .join(" · "),
  };
}

/** The crew's names as the run's head says them: "Dale Nguyen with Liam Kelly". */
export function crewNames(run: Run): string {
  const [first, ...rest] = run.crew.map((c) => c.name);
  return rest.length ? `${first} with ${rest.join(", ")}` : (first ?? "");
}

/** The kinds of work the run's visits are. */
function kindsOf(run: Run): string {
  return [...new Set(run.visits.map((v) => v.kind).filter(Boolean))].join(", ");
}

/** The day, one column a person, each visit placed by its time. */
export function DayDrawing({
  runs,
  zone,
  now = null,
  listed = [],
  onOpen,
}: {
  runs: Run[];
  zone: string;
  /** Now (ISO), when the day is today: the now line, and what is done. */
  now?: string | null;
  /** The visit records, for what the crew marked done. */
  listed?: Visit[];
  onOpen?: (visit: DayVisit) => void;
}) {
  const { first, last } = hoursOf(runs, zone);
  const nowMinute = now ? minuteOf(now, zone) : null;
  const top = (minute: number) => ((minute - first * 60) * HOUR) / 60;
  return (
    <div className="relative" style={{ height: (last - first) * HOUR + 16 }}>
      {Array.from({ length: last - first + 1 }, (_, i) => first + i).map((hour) => (
        <HourRow
          key={hour}
          className="absolute inset-x-0"
          style={{ top: (hour - first) * HOUR }}
          hour={formatMinuteOfDay(hour * 60)}
        />
      ))}
      <div className="absolute inset-y-0 right-0 left-13 flex gap-2">
        {runs.map((run) => (
          <div key={run.key} className="relative min-w-0 flex-1">
            {run.visits.map((visit) => {
              const s = minuteOf(visit.startsAt, zone) ?? first * 60;
              const e = minuteOf(visit.endsAt, zone) ?? s + 60;
              const block = blockOf(visit, zone, now, visitAt(visit, listed));
              const height = Math.max(((e - s) * HOUR) / 60, 40);
              return (
                <VisitBlock
                  key={visit.key}
                  className="absolute inset-x-0"
                  style={{ top: top(s), height }}
                  hasFact={height >= THREE_LINES}
                  {...block}
                  {...(onOpen
                    ? {
                        role: "button",
                        tabIndex: 0,
                        onClick: () => onOpen(visit),
                        // What a short block leaves out is still said.
                        ...(height < THREE_LINES
                          ? { "aria-label": [block.title, block.line, block.fact].join(", ") }
                          : {}),
                      }
                    : {})}
                />
              );
            })}
          </div>
        ))}
      </div>
      {nowMinute !== null && nowMinute >= first * 60 && nowMinute <= last * 60 ? (
        <NowLine
          className="absolute -left-1.5 right-0"
          style={{ top: top(nowMinute) }}
          time={formatClock(now, zone)}
        />
      ) : null}
    </div>
  );
}

/** One person's day on a phone: its head, then its visits in time order. */
export function RunList({
  run,
  zone,
  now = null,
  listed = [],
  onOpen,
}: {
  run: CrewRun | undefined;
  zone: string;
  now?: string | null;
  listed?: Visit[];
  onOpen?: (visit: DayVisit) => void;
}) {
  if (!run) return null;
  return (
    <>
      <RunHead
        className="self-stretch"
        crew={run.name ?? crewNames(run)}
        van={run.name ? crewNames(run) : ""}
        licence={kindsOf(run)}
        start={startOf(run, zone)}
      />
      <div className="flex flex-col gap-2 pt-2 self-stretch">
        {run.visits.map((visit) => (
          <VisitBlock
            key={visit.key}
            className="h-auto self-stretch"
            {...blockOf(visit, zone, now, visitAt(visit, listed))}
            {...(onOpen ? { role: "button", tabIndex: 0, onClick: () => onOpen(visit) } : {})}
          />
        ))}
      </div>
    </>
  );
}

function startOf(run: Run, zone: string): string {
  const first = run.visits[0];
  return first ? `First visit at ${formatClock(first.startsAt, zone)}` : "";
}

/** The day by person, from the roster. */
export function ScheduleDay({
  rostering,
  jobs,
  from,
  turn,
  onBook,
  onOpen,
  onMoved,
}: {
  rostering: Hooks;
  /** Counts what the page did to the day (a booking, an undo): the day is read again on each. */
  turn?: number;
  /** With the Jobs hooks, a visit pressed opens the Move a visit sheet. */
  jobs?: Pick<JobsHooks, "useVisits" | "useMoveVisit" | "useMoveTimes"> &
    Partial<Pick<JobsHooks, "useCrews" | "useCrewMembers" | "useCrewDays">>;
  /** A visit moved in the sheet: the page says so, with its undo. */
  onMoved?: (moved: Moved) => void;
  /** The date to open on; today in the business's zone by default. */
  from?: string;
  /** Book a visit (the Book a visit sheet). */
  onBook?: () => void;
  /** A visit pressed (the Move a visit sheet). */
  onOpen?: (visit: DayVisit) => void;
}) {
  const me = rostering.useMe();
  const [picked, setPicked] = useState<string | null>(from ?? null);
  const date = picked ?? me.data?.today ?? "";
  const week = rostering.useWeek({ from: date, to: date }, date !== "");
  const [chosen, setChosen] = useState<string | null>(null);
  const [moving, setMoving] = useState<MovingVisit | null>(null);
  const zoneNow = week.data?.zone ?? me.data?.zone ?? "UTC";
  const visits = jobs?.useVisits(
    { from: date, to: date ? addDays(date, 1) : date, zone: zoneNow },
    date !== "",
  );
  const teams = jobs?.useCrews?.();
  const members = jobs?.useCrewMembers?.();
  const staff = rostering.usePeople?.();
  // Who of each crew does not work this day: the host says, from their usual hours.
  const working = jobs?.useCrewDays?.(
    (teams?.data?.items ?? []).map((team) => team.id),
    // The day's own start, weekend or not (the week's helper keeps to working days).
    date ? [momentAt(date, 7, 0, zoneNow)] : [],
    zoneNow,
    date !== "",
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: read again when the page says so, not when the queries change
  useEffect(() => {
    if (!turn) return;
    void week.refetch?.();
    void visits?.refetch?.();
  }, [turn]);
  if (me.isPending) return <PageSkeleton inPage shape="calendar" label="the day" />;
  if (me.error || !me.data) return <FieldError>{rosterRefusal(me.error).message}</FieldError>;
  if (week.error) return <FieldError>{rosterRefusal(week.error).message}</FieldError>;
  const zone = week.data?.zone ?? me.data.zone;
  const crews = crewsOf(teams?.data?.items ?? [], members?.data?.items ?? []);
  const runs = crewRunsOfDay(
    week.data ? runsOfDay(week.data as { shifts: Shift[]; zone: string }, date) : [],
    crews,
  );
  const names = new Map((staff?.data?.people ?? []).map((p) => [p.account, p.name]));
  const awayOf = new Map(
    (working?.data?.crews ?? []).map((crew) => [crew.crewTeamId, crew.days[0]]),
  );
  /** Under a crew's name: who is on its visits today, then who of it is not working. */
  const peopleLine = (run: CrewRun) => {
    const crew = crews.find((c) => c.id === run.key);
    const away = crew
      ? awayLine(
          awayOf.get(crew.id),
          crew.members.map((m) => ({ account: m.account, name: names.get(m.account) ?? "" })),
        )
      : "";
    return [crewNames(run), away].filter(Boolean).join(" · ");
  };
  const now = date === me.data.today ? new Date().toISOString() : null;
  const shown = runs.find((r) => r.key === chosen) ?? runs[0];
  const book = onBook ? { onClick: onBook } : { disabled: true };
  const listed = (visits?.data?.items ?? []).map(visitOf);
  const open = jobs
    ? (visit: DayVisit) => {
        const found = visitAt(visit, listed);
        if (found?.starts && found.ends)
          setMoving({
            id: found.id,
            title: visit.title,
            place: visit.place,
            startsAt: found.starts,
            endsAt: found.ends,
            zone,
            arrivalWindow: found.arrivalWindow,
          });
        onOpen?.(visit);
      }
    : onOpen;
  return (
    <>
      {jobs && (
        <MoveVisit
          jobs={jobs}
          visit={moving}
          open={moving !== null}
          onOpenChange={(o) => !o && setMoving(null)}
          onMoved={onMoved}
        />
      )}
      <DayByPersonView
        title={date}
        previousPress={{ onClick: () => setPicked(addDays(date, -1)) }}
        nextPress={{ onClick: () => setPicked(addDays(date, 1)) }}
        // Planning tomorrow's runs waits for its stage (runs and routes).
        planRunsPress={{ disabled: true }}
        bookVisitPress={book}
        buttonPress={{ ...book, "aria-label": "Book a visit" }}
        runHeads={runs.map((run) => ({
          id: run.key,
          // The crew's name, and who is on its visits today.
          crew: run.name ?? crewNames(run),
          van: run.name ? peopleLine(run) : "",
          licence: kindsOf(run),
          start: startOf(run, zone),
        }))}
        toggleGroupItems={runs.map((run) => ({
          id: run.key,
          person: run.name ?? crewNames(run),
          pressed: run.key === shown?.key,
          toggleGroupItemPress: { onClick: () => setChosen(run.key) },
        }))}
        day={<DayDrawing runs={runs} zone={zone} now={now} listed={listed} onOpen={open} />}
        run={<RunList run={shown} zone={zone} now={now} listed={listed} onOpen={open} />}
      />
    </>
  );
}
