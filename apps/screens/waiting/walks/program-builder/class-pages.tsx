// The class plan, and what opens from it: a class's program, or one week written by itself.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { ChevronLeftIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { addDays, dateLine, mondayOf, weeksBetween } from "../model.ts";
import { copyOfWeek } from "./blocks.ts";
import {
  afterEachOther,
  type ClassProgram,
  endOf,
  type GymClass,
  lengthOf,
  longDays,
  newWeek,
  nextStart,
  THIS_WEEK,
  withWeeks,
  writtenIn,
} from "./class-plan.ts";
import { ClassPlanPage, type Look } from "./class-plan-page.tsx";
import { CLASSES, STREAMS } from "./class-samples.ts";
import { ClassWeek } from "./class-week.tsx";
import { aroundToday } from "./class-zoom.ts";
import { DayNamesContext } from "./day-names.ts";
import type { CardAction } from "./exercise-card.tsx";
import { leaveToast } from "./notes.tsx";
import { newPhase, type Phase, type PhaseLabel, weeksOf } from "./phases.ts";
import { PickDialog } from "./pick-dialog.tsx";
import { Program } from "./program.tsx";
import type { Thing } from "./shelf.ts";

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
          (p) => !p.weekly || p.id === next?.program || writtenIn(c, p) > 0,
        ),
      })),
    );
    open(next);
  };
  return { classes, setClasses, look, setLook, at, setAt };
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
  const writeWeek = (c: GymClass, monday: string) => {
    const added = newWeek(c, monday);
    const [first] = weeksOf(added.phases)[0]?.week.workouts ?? [];
    setAt({ cls: c.id, program: added.id, ...(first ? { workout: first.id } : {}) });
    put(c.id, (now) => ({ ...now, programs: afterEachOther([...now.programs, added]) }));
  };

  const open = classes.find((c) => c.id === at?.cls);
  const program = open?.programs.find((p) => p.id === at?.program);
  if (at && open && program) {
    const onPhases = (change: (phases: Phase[]) => Phase[]) =>
      putProgram(program.id, (p) => ({ ...p, phases: change(p.phases) }));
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
        {program.weekly && only ? (
          <>
            <h1 className="mb-2 text-xl font-semibold">{open.name}</h1>
            <ClassWeek
              c={open}
              program={program}
              week={only.week}
              workout={at.workout}
              onWeek={(change, said) => {
                const next = onPhases((phases) =>
                  phases.map((p) => ({
                    ...p,
                    weeks: p.weeks.map((w) => ({ ...w, own: w.own && change(w.own) })),
                  })),
                );
                if (said) say(open, said, next);
                else put(open.id, next);
              }}
              onGo={(by) => {
                const monday = addDays(program.from, 7 * by);
                const beside = open.programs.find((p) => p.from <= monday && endOf(p) > monday);
                if (beside)
                  return beside.weekly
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
              {open.name}, {dateLine(program.from)} to {dateLine(addDays(endOf(program), -1))}
            </p>
            <DayNamesContext value={{ names: longDays(open), fixed: false }}>
              <Program
                title={program.name}
                from={program.from}
                week={at.week ?? weeksBetween(program.from, THIS_WEEK)}
                workout={at.workout}
                phases={program.phases}
                onPhases={(change) => put(open.id, onPhases(change))}
                {...{ labels, onLabel }}
                actions={[
                  saveAction(program.phases),
                  {
                    label: "Remove from the class plan",
                    onSelect: () => remove(open, program, `${program.name} removed`),
                  },
                ]}
              />
            </DayNamesContext>
          </>
        )}
      </div>
    );
  }

  const planned = classes.find((c) => c.id === planning?.cls);
  const addProgram = (name: string, phases: Phase[], opens: boolean) => {
    if (!planned || !planning) return;
    const added = { id: crypto.randomUUID(), name, from: planning.from, phases };
    setPlanning(undefined);
    say(planned, `${name} starts ${dateLine(planning.from)}`, (c) => ({
      ...c,
      programs: afterEachOther([...c.programs, added]),
    }));
    if (opens) setAt({ cls: planned.id, program: added.id });
  };
  const saved = things.flatMap(({ id, kind, given }) =>
    kind === "program" && given?.phases ? [{ id, name: given.name, phases: given.phases }] : [],
  );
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
          after?.weekly ? writeWeek(c, monday) : setPlanning({ cls: c.id, from: monday })
        }
        onLength={(c, p, weeks) =>
          say(
            c,
            `${p.name} ends ${dateLine(addDays(p.from, 7 * weeks - 1))}`,
            putProgram(p.id, (x) => ({ ...x, phases: withWeeks(x.phases, weeks) })),
          )
        }
        actionsFor={(c) => [
          {
            label: "Add a program",
            onSelect: () => setTimeout(() => setPlanning({ cls: c.id, from: nextStart(c) })),
          },
          { label: "Write one week", onSelect: () => writeWeek(c, nextStart(c)) },
        ]}
      />
      {planning && planned ? (
        <PickDialog
          title="Add a program"
          description={`${planned.name}, from Monday ${dateLine(planning.from)}`}
          placeholder="Search programs, or name a new one"
          choices={saved.map(({ id, name, phases }) => ({
            id,
            name,
            detail: `${lengthOf(phases)} weeks`,
          }))}
          onPick={(id) => {
            const one = saved.find((s) => s.id === id);
            if (one) addProgram(one.name, copyOf(one.phases), false);
          }}
          onNew={(name) => addProgram(name, withWeeks([newPhase()], NEW_WEEKS), true)}
          onClose={() => setPlanning(undefined)}
        >
          <div className="border-t border-border pt-4">
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setPlanning(undefined);
                writeWeek(planned, planning.from);
              }}
            >
              Write one week
            </Button>
          </div>
        </PickDialog>
      ) : null}
    </>
  );
}
