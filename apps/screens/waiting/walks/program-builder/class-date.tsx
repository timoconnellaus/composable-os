// One date of a class: the workout written for it, or the one its program gives it.
import { Button } from "@composable-os/ui/components/button";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useEffect } from "react";
import { addDays, dateLine, LONG, weekdayOf } from "../model.ts";
import { type Block, type ChangeWeek, onlyWorkout, type Week } from "./blocks.ts";
import { daysName } from "./class-days.ts";
import {
  classDays,
  type DayWorkout,
  datesOf,
  dayOn,
  fillKey,
  type GymClass,
  insteadOf,
  nameOf,
} from "./class-plan.ts";
import { DayNamesContext } from "./day-names.ts";
import { followKeyboard } from "./phone.ts";
import { OnTheDayContext, ReadWeek } from "./read-week.tsx";
import { WeekList } from "./week-list.tsx";
import { TODAY } from "./when.ts";

export const longDay = (date: string) => `${LONG[weekdayOf(date)]} ${dateLine(date)}`;

/** The class date before or after. One that is over is only worth a look if something was done. */
function besideOf(c: GymClass, date: string, by: 1 | -1): string | undefined {
  const [from, until] = by > 0 ? [addDays(date, 1), addDays(date, 8)] : [addDays(date, -28), date];
  const all = datesOf(c, from, until).filter((d) => d.date >= TODAY || d.workout);
  return all.at(by > 0 ? 0 : -1)?.date;
}

export function ClassDate({
  c,
  date,
  day,
  onGo,
  onWeek,
  onOwn,
  onProgram,
  onProgramAgain,
  onCopy,
  onFill,
}: {
  c: GymClass;
  date: string;
  day: DayWorkout;
  onGo: (date: string) => void;
  /** Changes the workout that was written for this date. */
  onWeek: ChangeWeek;
  /** Writes one for this date, starting from the program's. */
  onOwn: () => void;
  onProgram: () => void;
  onProgramAgain: () => void;
  /** Copies the workout of a week ago. */
  onCopy: (from: DayWorkout) => void;
  onFill: (key: string, its: Week) => void;
}) {
  useEffect(followKeyboard, []);
  const earlier = besideOf(c, date, -1);
  const later = besideOf(c, date, 1);
  const { from } = day;
  const instead = from ? undefined : insteadOf(c, date);
  const last = dayOn(c, addDays(date, -7));
  const week = onlyWorkout(day.week, day.id);
  const weekday = weekdayOf(date);
  const names = {
    one: weekday,
    nameOf: (w: { days?: number[] }) =>
      (from ? LONG[weekday] : daysName(w.days, classDays(c))) ?? "",
    ...(from
      ? {}
      : {
          days: classDays(c),
          otherOn: (d: number) => {
            const its = dayOn(c, addDays(date, d - weekday));
            return its?.written && its.id !== day.id ? its.name || "Another workout" : undefined;
          },
        }),
  };
  /** The place to write a block in, that its program left open. */
  const write = (block: Block) => {
    const key = fillKey(date, block.id);
    const its = c.filled[key] ?? {
      ...{ workouts: [{ id: "", name: "" }], groups: [] },
      blocks: [{ ...block, workout: "", onTheDay: undefined }],
    };
    return (
      <DayNamesContext value={undefined}>
        <div className="w-full">
          {" "}
          <WeekList
            only="block"
            week={its}
            onWeek={(change) => onFill(key, change(its))}
            open={[]}
            onOpen={() => undefined}
          />
        </div>
      </DayNamesContext>
    );
  };
  return (
    <div className="mx-auto w-full max-w-2xl">
      <div className="flex min-h-9 flex-wrap items-center gap-1">
        <h2 className="mr-1 text-lg font-semibold">{longDay(date)}</h2>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Previous class"
          disabled={!earlier}
          onClick={() => earlier && onGo(earlier)}
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Next class"
          disabled={!later}
          onClick={() => later && onGo(later)}
        >
          <ChevronRightIcon aria-hidden />
        </Button>
        {!from && !day.written && last?.written ? (
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => onCopy(last)}>
            Copy last {LONG[weekday]}
          </Button>
        ) : null}
      </div>
      <div className="mb-6 flex flex-wrap items-center gap-2 empty:mb-2">
        {from ? (
          <>
            <p className="mr-auto text-muted-foreground phone:w-full">
              From {nameOf(from.program)}, week {from.week + 1}
            </p>
            <Button variant="outline" size="sm" onClick={onProgram}>
              Open program
            </Button>
            <Button variant="outline" size="sm" onClick={onOwn}>
              Change this day only
            </Button>
          </>
        ) : instead ? (
          <>
            <p className="mr-auto text-muted-foreground phone:w-full">
              Replaces {nameOf(instead)} on this day
            </p>
            <Button variant="outline" size="sm" onClick={onProgramAgain}>
              Go back to the program
            </Button>
          </>
        ) : null}
      </div>
      <DayNamesContext value={names}>
        {from ? (
          <OnTheDayContext value={write}>
            <ReadWeek week={week} sought={day.id} />
          </OnTheDayContext>
        ) : (
          <WeekList week={week} open={[day.id]} onOpen={() => undefined} onWeek={onWeek} />
        )}
      </DayNamesContext>
    </div>
  );
}
