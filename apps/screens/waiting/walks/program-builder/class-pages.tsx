// The class plan, and what opens from it: a class's program, or one week written by itself.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { ChevronLeftIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { addDays, dateLine, mondayOf, weeksBetween } from "../model.ts";
import { copyOfWeek, letterOf } from "./blocks.ts";
import { daysName, keptOnDays, movedTo, shortDay } from "./class-days.ts";
import {
  afterEachOther,
  blankWeek,
  type ClassProgram,
  classDays,
  eachWeek,
  endOf,
  type GymClass,
  isWeekly,
  lengthOf,
  nameOf,
  nextStart,
  THIS_WEEK,
  weekBefore,
  weeksLine,
  withTurns,
  withWeeks,
  workoutsOf,
  writtenIn,
} from "./class-plan.ts";
import { ClassPlanPage, type Look } from "./class-plan-page.tsx";
import { CLASSES, STREAMS } from "./class-samples.ts";
import { ClassWeek } from "./class-week.tsx";
import { aroundToday } from "./class-zoom.ts";
import { type DayNames, DayNamesContext } from "./day-names.ts";
import type { CardAction } from "./exercise-card.tsx";
import { leaveToast } from "./notes.tsx";
import { newPhase, type Phase, type PhaseLabel, weeksOf } from "./phases.ts";
import { PlanDialog, type Source } from "./plan-dialog.tsx";
import { Program } from "./program.tsx";
import type { Thing } from "./shelf.ts";
import { TODAY } from "./when.ts";

const NEW_WEEKS = 8;

interface At {
  cls: string;
  program: string;
  /** How many weeks in, and the workout there. */
  week?: number;
  workout?: string;
}

/** Kept by the page, so it is all still there after a look at something else. */
export function useClasses(phone: boolean) {
  const [classes, setClasses] = useState(CLASSES);
  const [look, setLook] = useState<Look>(() => ({
    zoom: "weeks",
    from: aroundToday("weeks", phone),
  }));
  const [at, open] = useState<At>();
  /** A week nothing was written in is not kept. */
  const setAt = (next: At | undefined) => {
    setClasses((all) =>
      all.map((c) => ({
        ...c,
        programs: c.programs.filter(
          (p) => !isWeekly(p) || p.name || p.id === next?.program || writtenIn(c, p) > 0,
        ),
      })),
    );
    open(next);
  };
  return { classes, setClasses, look, setLook, at, setAt };
}

/** Workouts to do in turn are Workout A, Workout B and so on, and say when they are next on. */
function namesIn(c: GymClass, p: ClassProgram): DayNames {
  const days = classDays(c);
  if (!p.turns) return { days, nameOf: (w) => daysName(w.days, days) };
  const all = workoutsOf(c, p).filter((w) => w.date >= TODAY);
  return {
    nameOf: (_, at) => `Workout ${letterOf(at)}`,
    nextOf: ({ id }) => {
      const dates = all.filter((w) => w.id === id).map((w) => shortDay(w.date));
      return dates.length > 0 ? `Next on ${dates.slice(0, 3).join(", ")}` : "";
    },
  };
}

const copyOf = (phases: Phase[]): Phase[] =>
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
  state: { classes, setClasses, look, setLook, at, setAt },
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
  const writeWeek = (c: GymClass, monday: string) =>
    add(c, {
      id: crypto.randomUUID(),
      name: "",
      from: monday,
      phases: eachWeek([newPhase()], () => blankWeek(c, monday)),
    });

  const open = classes.find((c) => c.id === at?.cls);
  const program = open?.programs.find((p) => p.id === at?.program);
  if (at && open && program) {
    const onPhases = (change: (phases: Phase[]) => Phase[]) =>
      putProgram(program.id, (p) => {
        const phases = change(p.phases);
        if (p.turns) return { ...p, phases };
        const had = new Map(p.phases.flatMap((x) => x.weeks).map((w) => [w.id, w.own]));
        const days = classDays(open);
        return {
          ...p,
          phases: eachWeek(phases, (own, id) => keptOnDays(had.get(id) ?? own, own, days)),
        };
      });
    const [only] = weeksOf(program.phases);
    return (
      <div className="flex flex-col gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 self-start text-muted-foreground"
          onClick={() => setAt(undefined)}
        >
          <ChevronLeftIcon aria-hidden />
          Class plan
        </Button>
        <DayNamesContext value={namesIn(open, program)}>
          {isWeekly(program) && only ? (
            <>
              <h1 className="mb-2 text-xl font-semibold">{open.name}</h1>
              <ClassWeek
                from={program.from}
                week={only.week}
                before={weekBefore(open, program)}
                workout={at.workout}
                onWeek={(change, said) => {
                  const next = onPhases((phases) => eachWeek(phases, change));
                  if (said) say(open, said, next);
                  else put(open.id, next);
                }}
                onGo={(by) => {
                  const monday = addDays(program.from, 7 * by);
                  const beside = open.programs.find((p) => p.from <= monday && endOf(p) > monday);
                  if (beside)
                    return isWeekly(beside)
                      ? () => setAt({ cls: open.id, program: beside.id })
                      : undefined;
                  return by > 0 && monday >= THIS_WEEK && writtenIn(open, program) > 0
                    ? () => writeWeek(open, monday)
                    : undefined;
                }}
              />
            </>
          ) : (
            <>
              <p className="text-muted-foreground">
                {program.name ? `${open.name}, ` : null}
                {dateLine(program.from)} to {dateLine(addDays(endOf(program), -1))}
              </p>
              <Program
                title={program.name || open.name}
                from={program.from}
                week={at.week ?? weeksBetween(program.from, THIS_WEEK)}
                workout={at.workout}
                phases={program.phases}
                onPhases={(change) => put(open.id, onPhases(change))}
                {...{ labels, onLabel }}
                actions={[
                  {
                    label: program.turns ? "Choose days for each workout" : "Take turns",
                    onSelect: () =>
                      say(
                        open,
                        program.turns
                          ? "Each workout is on its own days"
                          : "Each class does the next workout",
                        putProgram(program.id, (p) => withTurns(open, p, !p.turns)),
                      ),
                  },
                  saveAction(program.phases),
                  {
                    label: "Remove from the class plan",
                    onSelect: () => remove(open, program, `${nameOf(open, program)} removed`),
                  },
                ]}
              />
            </>
          )}
        </DayNamesContext>
      </div>
    );
  }

  const planned = classes.find((c) => c.id === planning?.cls);
  const next = planned?.programs.find((p) => planning && p.from >= planning.from);
  const last = planned?.programs.findLast((p) => planning && p.from < planning.from);
  const sources: Source[] = planned
    ? [
        ...[planned, ...classes.filter((c) => c !== planned)].flatMap((c) =>
          c.programs
            .filter((p, i) => writtenIn(c, p) > 0 && (!isWeekly(p) || i === c.programs.length - 1))
            .toReversed()
            .map((p) => ({
              id: p.id,
              name: isWeekly(p) ? `Week of ${dateLine(p.from)}` : nameOf(c, p),
              detail: `${c.name}, ${weeksLine(lengthOf(p.phases))}`,
              phases: p.phases,
              turns: p.turns,
            })),
        ),
        ...things.flatMap(({ id, kind, given }) =>
          kind === "program" && given?.phases
            ? [
                {
                  id,
                  name: given.name,
                  detail: `Library, ${weeksLine(lengthOf(given.phases))}`,
                  phases: given.phases,
                },
              ]
            : [],
        ),
      ]
    : [];
  return (
    <>
      <ClassPlanPage
        streams={STREAMS}
        {...{ classes, phone, look }}
        onLook={setLook}
        onProgram={(c, p, day) =>
          setAt({
            cls: c.id,
            program: p.id,
            ...(day ? { week: weeksBetween(p.from, mondayOf(day.date)), workout: day.id } : {}),
          })
        }
        onPlan={(c, monday, after) =>
          after && isWeekly(after) ? writeWeek(c, monday) : setPlanning({ cls: c.id, from: monday })
        }
        onLength={(c, p, weeks) =>
          say(
            c,
            `${nameOf(c, p)} ends ${dateLine(addDays(p.from, 7 * weeks - 1))}`,
            putProgram(p.id, (x) => ({ ...x, phases: withWeeks(x.phases, weeks) })),
          )
        }
        actionsFor={(c) => [
          {
            label: "Plan more weeks",
            onSelect: () => setTimeout(() => setPlanning({ cls: c.id, from: nextStart(c) })),
          },
        ]}
      />
      {planning && planned ? (
        <PlanDialog
          name={planned.name}
          from={planning.from}
          usual={last ? lengthOf(last.phases) : NEW_WEEKS}
          room={next && weeksBetween(planning.from, next.from)}
          sources={sources}
          onClose={() => setPlanning(undefined)}
          onAdd={({ name, weeks, source }) => {
            setPlanning(undefined);
            const phases = withWeeks(source ? copyOf(source.phases) : [newPhase()], weeks);
            const added = { id: crypto.randomUUID(), name, from: planning.from, phases };
            add(
              planned,
              source?.turns
                ? { ...added, turns: true }
                : {
                    ...added,
                    phases: eachWeek(phases, (own) =>
                      source ? movedTo(own, classDays(planned)) : blankWeek(planned, planning.from),
                    ),
                  },
            );
          }}
        />
      ) : null}
    </>
  );
}
