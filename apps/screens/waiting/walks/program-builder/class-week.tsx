// One week of a class written by itself: a workout for each of its days, in the same builder.
import { Button } from "@composable-os/ui/components/button";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { dateLine } from "../model.ts";
import type { ChangeWeek, Week } from "./blocks.ts";
import {
  type ClassProgram,
  filled,
  type GymClass,
  gapsIn,
  hasExercises,
  longDate,
  workoutsOf,
  writtenIn,
} from "./class-plan.ts";
import { DayNamesContext } from "./day-names.ts";
import { followKeyboard } from "./phone.ts";
import { Seek } from "./program.tsx";
import { WeekList } from "./week-list.tsx";

/** A workout dragged in from the library goes on a day without one, or nowhere. */
function forItsDays(next: Week, days: number): Week {
  if (next.workouts.length <= days) return next;
  const empty = next.workouts.findLast((w) => !hasExercises(next, w.id));
  return {
    ...next,
    workouts: next.workouts.filter((w) => w !== empty),
    blocks: next.blocks.filter((b) => b.workout !== empty?.id),
  };
}

export function ClassWeek({
  c,
  program,
  week,
  workout,
  onWeek,
  onGo,
}: {
  c: GymClass;
  program: ClassProgram;
  week: Week;
  /** The one to open it at. */
  workout?: string | undefined;
  onWeek: (change: (now: Week) => Week, said?: string) => void;
  /** To the week before or after. Undefined where there is none. */
  onGo: (by: 1 | -1) => (() => void) | undefined;
}) {
  const [open, setOpen] = useState(() => (workout ? [workout] : []));
  useEffect(followKeyboard, []);
  const names = workoutsOf(c, program).map((w) => longDate(w.date));
  const gaps = gapsIn(c, program);
  const change: ChangeWeek = (next) =>
    onWeek((now) => {
      const to = forItsDays(next(now), c.days.length);
      return to.workouts.length === c.days.length ? to : now;
    });
  const before = onGo(-1);
  const after = onGo(1);
  return (
    <div className="mx-auto w-full max-w-2xl">
      {/* The first is in view already, under the top of the page. */}
      <Seek workout={workout === week.workouts[0]?.id ? undefined : workout} />
      <div className="mb-6 flex min-h-9 flex-wrap items-center gap-1">
        <h2 className="mr-1 text-lg font-semibold">Week of {dateLine(program.from)}</h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous week"
          disabled={!before}
          onClick={before}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next week"
          disabled={!after}
          onClick={after}
        >
          <ChevronRightIcon aria-hidden />
        </Button>
        {gaps.length > 0 ? (
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => onWeek((now) => filled(now, gaps), "Copied from last week")}
          >
            {writtenIn(c, program) === 0 ? "Copy last week" : "Copy missing days from last week"}
          </Button>
        ) : null}
      </div>
      <DayNamesContext value={{ names, fixed: true }}>
        <WeekList week={week} open={open} onOpen={setOpen} onWeek={change} />
      </DayNamesContext>
    </div>
  );
}
