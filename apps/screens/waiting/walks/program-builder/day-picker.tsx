// The days a workout is on, as its heading, or a button where one day is looked at. A press opens them to change.
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Label } from "@composable-os/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { LONG } from "../model.ts";
import type { Week, Workout } from "./blocks.ts";
import { hasExercises } from "./class-days.ts";
import type { DayNames } from "./day-names.ts";

export function DayPicker({
  week,
  workout,
  names,
  onDay,
}: {
  week: Week;
  workout: Workout;
  names: DayNames;
  onDay: (day: number, on: boolean) => void;
}) {
  const on = workout.days ?? [];
  const name = names.nameOf(workout, week.workouts.indexOf(workout));
  const other = (day: number) => {
    const its = week.workouts.find((w) => w.id !== workout.id && w.days?.includes(day));
    return its && hasExercises(week, its.id) ? its.name || "Another workout" : names.otherOn?.(day);
  };
  const also = on.filter((d) => d !== names.one).map((d) => LONG[d]);
  return (
    <Popover>
      <PopoverTrigger asChild>
        {names.one === undefined ? (
          <button
            type="button"
            aria-label={`${name}: change its days`}
            className={cn(
              "-ml-2 flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-left font-bold outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
              on.length === 0 && "text-destructive",
            )}
          >
            {name}
            <ChevronDownIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </button>
        ) : (
          <Button variant="outline" size="sm" className="font-medium">
            {also.length > 0 ? `Also on ${also.join(", ")}` : "Use on other days"}
            <ChevronDownIcon aria-hidden className="size-3.5" />
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <ul aria-label="Days">
          {names.days?.map((day) => {
            const mine = on.includes(day);
            const now = mine ? undefined : other(day);
            return (
              <li key={day}>
                <Label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-base hover:bg-accent">
                  <Checkbox
                    checked={mine}
                    // It stays on one day at least.
                    disabled={mine && (on.length === 1 || day === names.one)}
                    onCheckedChange={(to) => onDay(day, to === true)}
                  />
                  <span>{LONG[day]}</span>
                  {now ? (
                    <span className="ml-auto truncate text-sm font-normal text-muted-foreground">
                      Now: {now}
                    </span>
                  ) : null}
                </Label>
              </li>
            );
          })}
        </ul>
        {names.classes && names.days ? (
          <p className="px-2 pt-2 pb-1 text-sm text-muted-foreground">
            This changes every week of the program.
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
