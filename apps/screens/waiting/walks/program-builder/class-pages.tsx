// The classes, one class week by week, and one of its days.
import { toast } from "@composable-os/ui/components/sonner";
import { useState } from "react";
import { addDays, dateLine, mondayOf } from "../model.ts";
import { ClassDay } from "./class-day.tsx";
import { ClassList } from "./class-list.tsx";
import {
  type GymClass,
  isEmptyWeek,
  type Order,
  THIS_WEEK,
  withProgram,
  withWeekAt,
} from "./class-plan.ts";
import { CLASSES } from "./class-samples.ts";
import { ClassWeeks } from "./class-weeks.tsx";
import { NewLabel } from "./new-label.tsx";
import { leaveToast } from "./notes.tsx";
import { OrderDialog } from "./order-dialog.tsx";
import { type Phase, type PhaseLabel, weeksOf } from "./phases.ts";
import { PickDialog } from "./pick-dialog.tsx";
import type { Thing } from "./shelf.ts";

interface At {
  cls: string;
  date?: string;
  /** The week somebody was in. */
  near?: string;
}
interface Adding {
  from: string;
  program?: { name: string; phases: Phase[] };
}

/** Kept by the page, so it is all still there after a look at something else. */
export function useClasses() {
  const [classes, setClasses] = useState(CLASSES);
  const [at, setAt] = useState<At>();
  return { classes, setClasses, at, setAt };
}

export function ClassPages({
  things,
  labels,
  onLabel,
  state: { classes, setClasses, at, setAt },
}: {
  things: Thing[];
  labels: PhaseLabel[];
  onLabel: (label: PhaseLabel) => void;
  state: ReturnType<typeof useClasses>;
}) {
  const [adding, setAdding] = useState<Adding>();
  const [labelling, setLabelling] = useState<{ monday: string; making?: boolean }>();
  const c = classes.find((x) => x.id === at?.cls);
  if (!c) return <ClassList classes={classes} onOpen={({ id }) => setAt({ cls: id })} />;

  const put = (change: (now: GymClass) => GymClass) =>
    setClasses((all) => all.map((x) => (x.id === c.id ? change(x) : x)));
  const onChange = (change: (now: GymClass) => GymClass, said?: string) => {
    put(change);
    if (said)
      toast(said, {
        action: {
          label: "Undo",
          onClick: () => {
            leaveToast();
            put(() => c);
          },
        },
      });
  };
  if (at?.date)
    return (
      <ClassDay
        c={c}
        date={at.date}
        onDate={(date) => setAt({ cls: c.id, date })}
        onBack={() => setAt({ cls: c.id, near: mondayOf(at.date ?? THIS_WEEK) })}
        onChange={onChange}
      />
    );

  const add = ({ name, phases }: NonNullable<Adding["program"]>, from: string, order?: Order) => {
    setAdding(undefined);
    const mondays = weeksOf(phases).map((_, i) => addDays(from, 7 * i));
    const over = mondays.filter((m) => !isEmptyWeek(c, m)).length;
    const replaced = over ? `, in place of ${times(over, "planned week")}` : "";
    onChange(
      (now) => withProgram(now, phases, from, order),
      `${name} added from ${dateLine(from)}${replaced}`,
    );
    setAt({ cls: c.id, near: from });
  };
  const programs = things.flatMap(({ id, kind, given }) =>
    kind === "program" && given?.phases ? [{ id, name: given.name, phases: given.phases }] : [],
  );
  const label = (monday: string, id: string | undefined) => {
    setLabelling(undefined);
    put((now) => {
      const week = now.weeks[monday];
      return week ? withWeekAt(now, monday, { ...week, label: id }) : now;
    });
  };
  return (
    <>
      <ClassWeeks
        c={c}
        labels={labels}
        near={at?.near}
        onBack={() => setAt(undefined)}
        onDay={(date) => setAt({ cls: c.id, date })}
        onProgram={(from) => setAdding({ from })}
        onLabel={(monday) => setLabelling({ monday })}
        onChange={onChange}
      />
      {adding && !adding.program ? (
        <PickDialog
          title="Add a program"
          description={`${c.name}, from Monday ${dateLine(adding.from)}`}
          placeholder="Search programs"
          choices={programs.map(({ id, name, phases }) => ({
            id,
            name,
            detail: `${times(weeksOf(phases).length, "week")}, ${times(mostWorkouts(phases), "workout")} a week`,
          }))}
          onPick={(id) => {
            const program = programs.find((p) => p.id === id);
            if (!program) return;
            const n = mostWorkouts(program.phases);
            if (n === c.days.length || n === 1) add(program, adding.from);
            else setAdding({ ...adding, program });
          }}
          onClose={() => setAdding(undefined)}
        />
      ) : null}
      {adding?.program ? (
        <OrderDialog
          c={c}
          name={adding.program.name}
          phases={adding.program.phases}
          onClose={() => setAdding(undefined)}
          onAdd={(order) => adding.program && add(adding.program, adding.from, order)}
        />
      ) : null}
      {labelling && !labelling.making ? (
        <PickDialog
          title="Set phase"
          description={`The week of ${dateLine(labelling.monday)}`}
          placeholder="Search phases"
          choices={[
            ...labels.map(({ id, name }) => ({ id, name })),
            { id: "", name: "No phase" },
            { id: "new", name: "New label" },
          ]}
          onPick={(id) =>
            id === "new"
              ? setLabelling({ ...labelling, making: true })
              : label(labelling.monday, id || undefined)
          }
          onClose={() => setLabelling(undefined)}
        />
      ) : null}
      {labelling?.making ? (
        <NewLabel
          taken={labels.map((l) => l.name)}
          onClose={() => setLabelling(undefined)}
          onAdd={(made) => {
            onLabel(made);
            label(labelling.monday, made.id);
          }}
        />
      ) : null}
    </>
  );
}

const times = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
const mostWorkouts = (phases: Phase[]) =>
  Math.max(1, ...weeksOf(phases).map((w) => w.week.workouts.length));
