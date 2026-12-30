// What a workout goes by: its place in the week, or on set days, its days.
import { createContext, useContext } from "react";
import type { Workout } from "./blocks.ts";

export interface DayNames {
  nameOf: (workout: Workout, at: number) => string;
  /** The days to choose from, on set days. */
  days?: number[];
  /** What else is on a day that could be chosen. */
  otherOn?: (day: number) => string | undefined;
  /** The one day that is looked at, whose workout is here by itself. */
  one?: number;
  /** In a class's program, where a block can be left to write for each class. */
  classes?: boolean;
  /** When it is on next. */
  nextOf?: (workout: Workout) => string;
}
export const DayNamesContext = createContext<DayNames | undefined>(undefined);

export function usePlaceName(workouts: Workout[]): (at: number) => string {
  const names = useContext(DayNamesContext);
  return (at) => {
    const workout = workouts[at];
    return names && workout ? names.nameOf(workout, at) : `Workout ${at + 1}`;
  };
}
