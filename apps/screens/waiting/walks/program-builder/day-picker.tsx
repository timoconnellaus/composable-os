// The days a class's workout is on, as its heading. A press opens them to change.
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Label } from "@composable-os/ui/components/label";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import { LONG } from "../model.ts";
import type { Week, Workout } from "./blocks.ts";
import { daysName, hasExercises } from "./class-days.ts";

export function DayPicker({
  week,
  workout,
  days,
  onDay,
}: {
  week: Week;
  workout: Workout;
  days: number[];
  onDay: (day: number, on: boolean) => void;
}) {
  const on = workout.days ?? [];
  const name = daysName(on, days);
  return (
    <Popover>
      <PopoverTrigger asChild>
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
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <ul aria-label="Days">
          {days.map((day) => {
            const mine = on.includes(day);
            const other = week.workouts.find((w) => w.id !== workout.id && w.days?.includes(day));
            const written = other && hasExercises(week, other.id);
            return (
              <li key={day}>
                <Label className="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-2 text-base hover:bg-accent">
                  <Checkbox
                    checked={mine}
                    // It stays on one day at least.
                    disabled={mine && on.length === 1}
                    onCheckedChange={(to) => onDay(day, to === true)}
                  />
                  <span>{LONG[day]}</span>
                  {written ? (
                    <span className="ml-auto truncate text-sm font-normal text-muted-foreground">
                      {other.name || "Has a workout"}
                    </span>
                  ) : null}
                </Label>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
