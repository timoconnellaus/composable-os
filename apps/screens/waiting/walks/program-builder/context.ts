// What every card in a program shares: what the gym weighs in, and who the program is for.
import { createContext, type PointerEvent } from "react";
import type { Drag } from "./drag.ts";
import type { ExerciseType, Field, ProgramExercise, ProgramSet, WeightUnit } from "./model.ts";

export const WeightUnitContext = createContext<WeightUnit>("kg");

/** A level by its key, with the name it goes by in case it is not in this program's copy. */
export type LevelRef = Pick<ProgramExercise, "key" | "name">;

type DoneSet = Partial<Record<Field, string>>;

export interface Session {
  /** A day, like 2026-12-21. */
  on: string;
  sets: (DoneSet & Partial<Pick<ProgramSet, "type">>)[];
}

/** What someone has done of an exercise, for one exercise type. */
export interface History {
  type: ExerciseType;
  /** Oldest first, and never none. */
  sessions: [Session, ...Session[]];
}

export interface Person {
  name: string;
  /** By an exercise's or a level's key. */
  history: Record<string, History>;
  /** By a progression's key. */
  currentLevels: Record<string, LevelRef>;
}

/** What is being dragged, for the lists inside a card. */
export const DragContext = createContext<{
  drag?: Drag | undefined;
  dragged?: ProgramExercise | undefined;
  onPointerDown: (e: PointerEvent<HTMLElement>, key: string) => void;
}>({ onPointerDown: () => undefined });

/** In the library: for anyone, so without weights. */
export const ForAnyoneContext = createContext(false);

/** Where the library opens beside what is on the page, by its id. */
export const BesideContext = createContext("beside");

/** In a block with a block type: an exercise asks for one round, not for sets. */
export const RoundContext = createContext<Round | undefined>(undefined);

export interface Round {
  /** How many there are, when that is set. Then each can ask for something else. */
  count?: number;
  /** When it has its turn. */
  when?: string | undefined;
  /** Its reps, when the block sets them for every exercise. */
  reps?: string;
  /** The clock says how long, so an amount can be left out. */
  open?: boolean;
}

/** Undefined where the program is not for one person. */
export const PersonContext = createContext<
  { person: Person; onCurrent: (progression: string, level?: LevelRef) => void } | undefined
>(undefined);
