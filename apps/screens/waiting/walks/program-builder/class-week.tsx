// One week of a class by itself: a workout for each of its days, in the same builder.
import { Button } from "@composable-os/ui/components/button";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { addDays, dateLine } from "../model.ts";
import type { ChangeWeek, Week } from "./blocks.ts";
import { filledFrom, hasExercises } from "./class-days.ts";
import { followKeyboard } from "./phone.ts";
import { Seek } from "./program.tsx";
import { WeekList } from "./week-list.tsx";

export function ClassWeek({
  from,
  week,
  before,
  workout,
  onWeek,
  onGo,
}: {
  /** Its Monday. */
  from: string;
  week: Week;
  /** What the class did the week before. */
  before: Week | undefined;
  /** The one to open it at. */
  workout?: string | undefined;
  onWeek: (change: (now: Week) => Week, said?: string) => void;
  /** To the week before or after. Undefined where there is none. */
  onGo: (by: 1 | -1) => (() => void) | undefined;
}) {
  const [open, setOpen] = useState(() => (workout ? [workout] : []));
  useEffect(followKeyboard, []);
  const change: ChangeWeek = (next) => onWeek(next);
  const written = week.workouts.filter((w) => hasExercises(week, w.id)).length;
  const last = before && filledFrom(week, before).workouts.length > week.workouts.length;
  const earlier = onGo(-1);
  const later = onGo(1);
  return (
    <div className="mx-auto w-full max-w-2xl">
      {/* The first is in view already, under the top of the page. */}
      <Seek workout={workout === week.workouts[0]?.id ? undefined : workout} />
      <div className="mb-6 flex min-h-9 flex-wrap items-center gap-1">
        <h2 className="mr-1 text-lg font-semibold">
          {dateLine(from)} to {dateLine(addDays(from, 6))}
        </h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous week"
          disabled={!earlier}
          onClick={earlier}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next week"
          disabled={!later}
          onClick={later}
        >
          <ChevronRightIcon aria-hidden />
        </Button>
        {before && last ? (
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => onWeek((now) => filledFrom(now, before), "Copied from last week")}
          >
            {written === 0 ? "Copy last week" : "Copy missing days from last week"}
          </Button>
        ) : null}
      </div>
      <WeekList week={week} open={open} onOpen={setOpen} onWeek={change} />
    </div>
  );
}
