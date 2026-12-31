// Dates that have a workout of their own in place of the program's, said where the program's workout is.
import { Button } from "@composable-os/ui/components/button";
import { createContext, useContext } from "react";
import type { Workout } from "./blocks.ts";

export interface Replaced {
  /** How many weeks into the program. */
  week: number;
  /** Monday being 0. */
  day: number;
  /** "Fri 1 Jan" */
  on: string;
  /** What is done instead. */
  name: string;
  onOpen: () => void;
}
/** The ones of the week that is shown. */
export const ReplacedContext = createContext<Replaced[]>([]);

/** Under a workout, those of its days. Without one, those that belong to no workout, as they are in order. */
export function ReplacedLines({ week, workout }: { week: Workout[]; workout?: Workout }) {
  const all = useContext(ReplacedContext).filter((r) =>
    workout ? workout.days?.includes(r.day) : !week.some((w) => w.days?.includes(r.day)),
  );
  return all.map(({ on, name, onOpen }) => (
    <p key={on} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1">
      <span className="font-medium">
        {on} has {name || "another workout"} instead
      </span>
      {/* Over the heading, which opens the workout wherever it is pressed. */}
      <Button variant="outline" size="sm" className="relative z-10" onClick={onOpen}>
        Open {on}
      </Button>
    </p>
  ));
}
