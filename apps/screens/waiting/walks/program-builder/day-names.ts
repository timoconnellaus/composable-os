// What a workout goes by: its place in the week, or in a class the days it is on.
import { createContext, useContext } from "react";
import type { Workout } from "./blocks.ts";

export interface DayNames {
  nameOf: (workout: Workout, at: number) => string;
  /** The class's days to choose from. Without them, the workouts take turns. */
  days?: number[];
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
