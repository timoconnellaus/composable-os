// What a workout goes by: its place in the week, or in a class the day it is on.
import { createContext, useContext } from "react";

export interface DayNames {
  names: string[];
  /** Every day has its own workout, so none is added or taken away. */
  fixed: boolean;
}
export const DayNamesContext = createContext<DayNames | undefined>(undefined);

/** From its place among this many. */
export function usePlaceName(count: number): (at: number) => string {
  const days = useContext(DayNamesContext);
  return (at) => (days?.names.length === count && days.names[at]) || `Workout ${at + 1}`;
}
