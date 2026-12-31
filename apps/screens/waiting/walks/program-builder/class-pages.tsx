// The class plan, and what opens from it: a class's program, or one of its dates.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { ChevronLeftIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { firstLook } from "../looks.ts";
import { addDays, dateLine, mondayOf, weekdayOf, weeksBetween } from "../model.ts";
import { ClassIcon } from "../parts.tsx";
import { copyOfWeek, onlyWorkout, type Week, withoutWorkout } from "./blocks.ts";
import { ClassDate } from "./class-date.tsx";
import { daysName, hasExercises, movedTo, shortDay, together, withoutThose } from "./class-days.ts";
import { ClassDialog, StartDialog, StreamDialog } from "./class-dialogs.tsx";
import {
  afterEachOther,
  anyDay,
  blankOn,
  blankWeek,
  type ClassProgram,
  classDays,
  copiedFromLast,
  dayOn,
  eachWeek,
  endOf,
  forOneDate,
  freeMondays,
  type GymClass,
  isWritten,
  lengthOf,
  mondaysFor,
  mostWorkouts,
  nameOf,
  nextStart,
  replacedIn,
  type Stream,
  THIS_WEEK,
  timesText,
  weeksLine,
  withDaysKept,
  withNewDays,
  withOwn,
  withoutBlank,
  withTurns,
  withWeeks,
  workoutsOf,
} from "./class-plan.ts";
import { ClassPlanPage, type Look } from "./class-plan-page.tsx";
import { CLASSES, STREAMS } from "./class-samples.ts";
import { aroundToday } from "./class-zoom.ts";
import { type DayNames, DayNamesContext } from "./day-names.ts";
import type { CardAction } from "./exercise-card.tsx";
import { leaveToast } from "./notes.tsx";
import { newPhase, type Phase, type PhaseLabel } from "./phases.ts";
import { fromLibrary, PlanDialog, type Source } from "./plan-dialog.tsx";
import { Program } from "./program.tsx";
import { planOf } from "./publish.ts";
import type { Thing } from "./shelf.ts";
import { TODAY } from "./when.ts";

const NEW_WEEKS = 8;

/** What is open: a date, or a program. */
type At = { cls: string } & (
  | { date: string }
  | {
      program: string;
      /** How many weeks in, and the workout there. */
      week?: number;
      workout?: string;
    }
);

/** Kept by the page, so it is all still there after a look at something else. */
export function useClasses(phone: boolean) {
  const [classes, setClasses] = useState(CLASSES);
  const [streams, setStreams] = useState(STREAMS);
  const [look, setLook] = useState<Look>(() => ({
    zoom: "weeks",
    from: aroundToday("weeks", phone),
  }));
  const [at, open] = useState<At>();
  /** A date with nothing yet opens with an empty workout, which is not kept if it stays so. */
  const setAt = (next: At | undefined) => {
    setClasses((all) =>
      all.map((had) => {
        const c = withoutBlank(had);
        return next && "date" in next && next.cls === c.id && !dayOn(c, next.date)
          ? withOwn(c, next.date, (its) => together([its, blankOn([[weekdayOf(next.date)]])]))
          : c;
      }),
    );
    open(next);
  };
  return { classes, setClasses, streams, setStreams, look, setLook, at, setAt };
}

/** In order they are Workout 1, Workout 2 and so on, and say when they are next on. */
function namesIn(c: GymClass, p: ClassProgram): DayNames {
  const days = classDays(c);
  if (!p.turns) return { days, classes: true, nameOf: (w) => daysName(w.days, days) };
  const all = workoutsOf(c, p).filter((w) => w.date >= TODAY);
  return {
    classes: true,
    nameOf: (_, at) => `Workout ${at + 1}`,
    nextOf: ({ id }) => {
      const dates = all.filter((w) => w.id === id).map((w) => shortDay(w.date));
      return dates.length > 0 ? `Next on ${dates.slice(0, 3).join(", ")}` : "";
    },
  };
}

export const copyOf = (phases: Phase[]): Phase[] =>
  phases.map((p) => ({
    ...p,
    id: crypto.randomUUID(),
    weeks: p.weeks.map((w) => ({
      id: crypto.randomUUID(),
      own: w.own && copyOfWeek(w.own),
    })),
  }));

export function ClassPages({
  phone,
  things,
  labels,
  onLabel,
  state: { classes, setClasses, streams, setStreams, look, setLook, at, setAt },
  saveAction,
}: {
  phone: boolean;
  things: Thing[];
  labels: PhaseLabel[];
  onLabel: (label: PhaseLabel) => void;
  state: ReturnType<typeof useClasses>;
  saveAction: (phases: Phase[]) => CardAction;
}): ReactNode {
  const [planning, setPlanning] = useState<{ cls: string; from: string }>();
  /** The class or stream being added or changed. */
  const [editing, setEditing] = useState<{ stream: string; cls?: GymClass } | { look: Stream }>();
  const [starting, setStarting] = useState(false);
  const put = (id: string, change: (c: GymClass) => GymClass) =>
    setClasses((all) => all.map((c) => (c.id === id ? change(c) : c)));
  /** Changes a class, saying so with a way back. */
  const say = (c: GymClass, said: string, change: (c: GymClass) => GymClass) => {
    put(c.id, change);
    toast(said, {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          put(c.id, () => c);
        },
      },
    });
  };
  /** Changes which classes and streams there are, with a way back. */
  const sayAll = (said: string, next: { classes?: GymClass[]; streams?: Stream[] }) => {
    if (next.classes) setClasses(next.classes);
    if (next.streams) setStreams(next.streams);
    toast(said, {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          if (next.classes) setClasses(classes);
          if (next.streams) setStreams(streams);
        },
      },
    });
  };
  const putProgram = (id: string, change: (p: ClassProgram) => ClassProgram) => (c: GymClass) => ({
    ...c,
    programs: afterEachOther(c.programs.map((p) => (p.id === id ? change(p) : p))),
  });
  const remove = (c: GymClass, program: ClassProgram, said: string) => {
    setAt(undefined);
    say(c, said, (now) => ({
      ...now,
      programs: now.programs.filter((p) => p.id !== program.id),
    }));
  };
  const add = (c: GymClass, added: ClassProgram) => {
    setAt({ cls: c.id, program: added.id });
    put(c.id, (now) => ({ ...now, programs: afterEachOther([...now.programs, added]) }));
  };
  const back = (
    <Button
      variant="ghost"
      size="sm"
      className="-ml-3 self-start text-muted-foreground"
      onClick={() => setAt(undefined)}
    >
      <ChevronLeftIcon aria-hidden />
      Class plan
    </Button>
  );

  const open = classes.find((c) => c.id === at?.cls);
  const stream = streams.find((s) => s.id === open?.stream);
  const day = open && at && "date" in at ? dayOn(open, at.date) : undefined;
  if (open && day) {
    const { date, from } = day;
    const weekday = weekdayOf(date);
    const own = (its: Week) => ({
      ...its,
      workouts: its.workouts.map((w) => ({ ...w, days: [weekday] })),
    });
    /** Puts this in place of what the date has. */
    const write = (its: Week) => (c: GymClass) =>
      withOwn(c, date, (now) => together([withoutThose(now, [weekday]), own(its)]));
    return (
      <div className="flex flex-col gap-2">
        {back}
        <div className="mx-auto mt-2 mb-4 flex w-full max-w-2xl items-center gap-3">
          {stream ? (
            <ClassIcon look={stream} className="size-11 rounded-lg [&>svg]:size-6" />
          ) : null}
          <div className="min-w-0">
            <h1 className="text-xl font-semibold">{open.name}</h1>
            <p className="text-muted-foreground">
              {[stream?.name, timesText(open.days.find((d) => d.day === weekday)?.times ?? [])]
                .filter(Boolean)
                .join(", ")}
            </p>
          </div>
        </div>
        <ClassDate
          {...{ c: open, date, day }}
          onGo={(to) => setAt({ cls: open.id, date: to })}
          onWeek={(change) => {
            const next = change(onlyWorkout(day.week, day.id));
            const days = next.workouts.flatMap((w) => w.days ?? []);
            const others = withoutWorkout(day.week, day.id);
            const lost = others.workouts.filter(
              (w) => hasExercises(others, w.id) && w.days?.some((d) => days.includes(d)),
            );
            const to = (c: GymClass) =>
              withOwn(c, date, () => together([withoutThose(others, days), next]));
            if (lost.length > 0)
              say(open, `${lost[0]?.name || "The other workout"} was replaced`, to);
            else put(open.id, to);
          }}
          onOwn={() => put(open.id, write(forOneDate(onlyWorkout(day.week, day.id))))}
          onProgram={() =>
            from &&
            setAt({ cls: open.id, program: from.program.id, week: from.week, workout: day.id })
          }
          onProgramAgain={() =>
            say(open, "The program’s workout is back", (c) =>
              withOwn(c, date, (now) => withoutThose(now, [weekday])),
            )
          }
          onCopy={(last) =>
            say(
              open,
              `Copied from ${shortDay(last.date)}`,
              write(forOneDate(onlyWorkout(last.week, last.id))),
            )
          }
          onFill={(key, its) =>
            put(open.id, (c) => ({ ...c, filled: { ...c.filled, [key]: its } }))
          }
        />
      </div>
    );
  }
  const program =
    at && "program" in at ? open?.programs.find((p) => p.id === at.program) : undefined;
  if (at && "program" in at && open && program) {
    const onPhases = (change: (phases: Phase[]) => Phase[]) =>
      putProgram(program.id, (p) => {
        const phases = change(p.phases);
        return {
          ...p,
          phases: p.turns ? phases : withDaysKept(p.phases, phases, classDays(open)),
        };
      });
    return (
      <div className="flex flex-col gap-2">
        {back}
        <p className="flex items-center gap-2 text-muted-foreground">
          {stream ? <ClassIcon look={stream} /> : null}
          {open.name}, {dateLine(program.from)} to {dateLine(addDays(endOf(program), -1))}
        </p>
        <DayNamesContext value={namesIn(open, program)}>
          <Program
            title={program.name}
            onTitle={(name) =>
              put(
                open.id,
                putProgram(program.id, (p) => ({ ...p, name })),
              )
            }
            publish={{
              ...{ now: planOf(program), given: program.given, to: open.name, labels },
              nameOf: namesIn(open, program).nameOf,
              onPublish: (given) =>
                put(
                  open.id,
                  putProgram(program.id, (p) => ({ ...p, given })),
                ),
            }}
            from={program.from}
            week={at.week ?? weeksBetween(program.from, THIS_WEEK)}
            workout={at.workout}
            turns={!!program.turns}
            replaced={replacedIn(open, program).map((r) => ({
              ...r,
              on: shortDay(r.date),
              onOpen: () => setAt({ cls: open.id, date: r.date }),
            }))}
            onTurns={(turns) =>
              say(
                open,
                turns ? "Each class does the next workout" : "Each workout has its own days",
                putProgram(program.id, (p) => withTurns(open, p, turns)),
              )
            }
            phases={program.phases}
            onPhases={(change) => put(open.id, onPhases(change))}
            {...{ labels, onLabel }}
            actions={[
              saveAction(program.phases),
              // One that has started stays where it is.
              ...(program.from > TODAY
                ? [
                    {
                      label: "Change when it starts",
                      onSelect: () => setTimeout(() => setStarting(true)),
                    },
                  ]
                : []),
              {
                label: "Remove from the class plan",
                onSelect: () => remove(open, program, `${nameOf(program)} removed`),
              },
            ]}
          />
        </DayNamesContext>
        {starting ? (
          <StartDialog
            name={program.name || "the program"}
            from={program.from}
            weeks={lengthOf(program.phases)}
            starts={mondaysFor(open, program)}
            onClose={() => setStarting(false)}
            onSave={(from) => {
              setStarting(false);
              if (from !== program.from)
                say(
                  open,
                  `${nameOf(program)} starts ${dateLine(from)}`,
                  putProgram(program.id, (p) => ({ ...p, from })),
                );
            }}
          />
        ) : null}
      </div>
    );
  }

  const planned = classes.find((c) => c.id === planning?.cls);
  const sources: Source[] = planned
    ? [
        ...[planned, ...classes.filter((c) => c !== planned)].flatMap((c) =>
          c.programs
            .filter(isWritten)
            .toReversed()
            .map((p) => ({
              id: p.id,
              name: nameOf(p),
              detail: `${c.name}, ${weeksLine(lengthOf(p.phases))}`,
              phases: p.phases,
              turns: p.turns,
            })),
        ),
        ...fromLibrary(things),
      ]
    : [];
  return (
    <>
      <ClassPlanPage
        {...{ streams, classes, labels, phone, look }}
        onLook={setLook}
        onProgram={(c, p) => setAt({ cls: c.id, program: p.id })}
        onDate={(c, date) => setAt({ cls: c.id, date })}
        onPlan={(c, monday) => setPlanning({ cls: c.id, from: monday })}
        onLength={(c, p, weeks) =>
          say(
            c,
            `${nameOf(p)} ends ${dateLine(addDays(p.from, 7 * weeks - 1))}`,
            putProgram(p.id, (x) => ({ ...x, phases: withWeeks(x.phases, weeks) })),
          )
        }
        actionsFor={(c) => {
          const copied = look.zoom === "days" && copiedFromLast(c, mondayOf(look.from));
          return [
            {
              label: "Add a program",
              onSelect: () => setTimeout(() => setPlanning({ cls: c.id, from: nextStart(c) })),
            },
            ...(copied
              ? [
                  {
                    label: "Copy missing days from last week",
                    onSelect: () => say(c, "Copied from last week", () => copied),
                  },
                ]
              : []),
            {
              label: "Edit class",
              onSelect: () => setTimeout(() => setEditing({ stream: c.stream, cls: c })),
            },
          ];
        }}
        onStream={(s) => setEditing({ look: s })}
        onAddStream={() =>
          setEditing({ look: { ...firstLook(streams), id: crypto.randomUUID(), name: "" } })
        }
        onAddClass={(s) => setEditing({ stream: s.id })}
      />
      {editing && "stream" in editing ? (
        <ClassDialog
          {...{ streams, cls: editing.cls, stream: editing.stream }}
          taken={classes.filter((c) => c !== editing.cls).map((c) => c.name)}
          onClose={() => setEditing(undefined)}
          onSave={({ days, ...details }) => {
            const { cls } = editing;
            setEditing(undefined);
            if (cls)
              say(cls, `${details.name} saved`, (c) => ({ ...withNewDays(c, days), ...details }));
            else
              sayAll(`${details.name} added`, {
                classes: [
                  ...classes,
                  { ...details, days, id: crypto.randomUUID(), programs: [], own: {}, filled: {} },
                ],
              });
          }}
          onEnd={() => {
            setEditing(undefined);
            sayAll(`${editing.cls?.name} ended`, {
              classes: classes.filter((c) => c !== editing.cls),
            });
          }}
        />
      ) : null}
      {editing && "look" in editing ? (
        <StreamDialog
          stream={editing.look}
          isNew={!streams.includes(editing.look)}
          taken={streams.filter((s) => s !== editing.look).map((s) => s.name)}
          onClose={() => setEditing(undefined)}
          onSave={(next) => {
            const had = streams.includes(editing.look);
            setEditing(undefined);
            sayAll(`${next.name} ${had ? "saved" : "added"}`, {
              streams: had ? streams.map((s) => (s.id === next.id ? next : s)) : [...streams, next],
            });
          }}
          onRemove={
            streams.includes(editing.look) && !classes.some((c) => c.stream === editing.look.id)
              ? () => {
                  setEditing(undefined);
                  sayAll(`${editing.look.name} removed`, {
                    streams: streams.filter((s) => s !== editing.look),
                  });
                }
              : undefined
          }
        />
      ) : null}
      {planning && planned ? (
        <PlanDialog
          name={planned.name}
          from={planning.from}
          starts={freeMondays(planned)}
          usualAt={(from) => {
            const last = planned.programs.findLast((p) => p.from < from);
            return last ? lengthOf(last.phases) : NEW_WEEKS;
          }}
          roomAt={(from) => {
            const next = planned.programs.find((p) => p.from >= from);
            return next && weeksBetween(from, next.from);
          }}
          sources={sources}
          onClose={() => setPlanning(undefined)}
          onAdd={({ name, from, weeks, source }) => {
            setPlanning(undefined);
            const phases = withWeeks(source ? copyOf(source.phases) : [newPhase()], weeks);
            const added = { id: crypto.randomUUID(), name, from, phases };
            add(
              planned,
              // With more workouts than the class has days, they can't each have one.
              source && (source.turns || mostWorkouts(phases) > planned.days.length)
                ? { ...added, turns: true, phases: eachWeek(phases, anyDay) }
                : {
                    ...added,
                    phases: eachWeek(phases, (own) =>
                      source ? movedTo(own, classDays(planned)) : blankWeek(planned, from),
                    ),
                  },
            );
          }}
        />
      ) : null}
    </>
  );
}
