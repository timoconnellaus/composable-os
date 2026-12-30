// The class plan, and what opens from it: a class's program, or one of its days.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { ChevronLeftIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { addDays, dateLine, weeksBetween } from "../model.ts";
import { copyOfWeek } from "./blocks.ts";
import { ClassDay } from "./class-day.tsx";
import {
  afterEachOther,
  type ClassProgram,
  endOf,
  type GymClass,
  lengthOf,
  nextStart,
  THIS_WEEK,
  withWeeks,
} from "./class-plan.ts";
import { ClassPlanPage, firstShown } from "./class-plan-page.tsx";
import { CLASSES, STREAMS } from "./class-samples.ts";
import type { CardAction } from "./exercise-card.tsx";
import { leaveToast } from "./notes.tsx";
import { newPhase, type Phase, type PhaseLabel } from "./phases.ts";
import { PickDialog } from "./pick-dialog.tsx";
import { Program } from "./program.tsx";
import type { Thing } from "./shelf.ts";

const NEW_WEEKS = 8;

type At = { cls: string; program: string } | { cls: string; date: string };

/** Kept by the page, so it is all still there after a look at something else. */
export function useClasses(phone: boolean) {
  const [classes, setClasses] = useState(CLASSES);
  const [from, setFrom] = useState(() => firstShown(phone));
  const [at, setAt] = useState<At>();
  return { classes, setClasses, from, setFrom, at, setAt };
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
  state: { classes, setClasses, from, setFrom, at, setAt },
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

  const open = classes.find((c) => c.id === at?.cls);
  const stream = STREAMS.find((s) => s.id === open?.stream);
  if (at && "date" in at && open && stream)
    return (
      <ClassDay
        c={open}
        stream={stream}
        date={at.date}
        onDate={(date) => setAt({ cls: open.id, date })}
        onBack={() => setAt(undefined)}
        onWritten={(change, said) => {
          const next = (c: GymClass) => ({ ...c, written: change(c.written) });
          if (said) say(open, said, next);
          else put(open.id, next);
        }}
      />
    );
  const program =
    at && "program" in at ? open?.programs.find((p) => p.id === at.program) : undefined;
  if (open && program)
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
        <p className="text-muted-foreground">
          {open.name}, {dateLine(program.from)} to {dateLine(addDays(endOf(program), -1))}
        </p>
        <Program
          title={program.name}
          from={program.from}
          week={weeksBetween(program.from, THIS_WEEK)}
          phases={program.phases}
          onPhases={(change) =>
            put(
              open.id,
              putProgram(program.id, (p) => ({ ...p, phases: change(p.phases) })),
            )
          }
          {...{ labels, onLabel }}
          actions={[
            saveAction(program.phases),
            {
              label: "Remove from the class plan",
              onSelect: () => {
                setAt(undefined);
                say(open, `${program.name} removed`, (c) => ({
                  ...c,
                  programs: c.programs.filter((p) => p.id !== program.id),
                }));
              },
            },
          ]}
        />
      </div>
    );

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
        {...{ classes, phone, from }}
        onFrom={setFrom}
        onProgram={(c, p) => setAt({ cls: c.id, program: p.id })}
        onDay={(c, date) => setAt({ cls: c.id, date })}
        onPlan={(c, monday) => setPlanning({ cls: c.id, from: monday })}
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
        ]}
      />
      {planning && planned ? (
        <PickDialog
          title={`Plan ${planned.name}`}
          description={`From Monday ${dateLine(planning.from)}`}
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
          {planned.daily ? null : (
            <div className="border-t border-border pt-4">
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setPlanning(undefined);
                  say(planned, `${planned.name} is planned one day at a time`, (c) => ({
                    ...c,
                    daily: planning.from,
                  }));
                }}
              >
                Plan one day at a time instead
              </Button>
            </div>
          )}
        </PickDialog>
      ) : null}
    </>
  );
}
