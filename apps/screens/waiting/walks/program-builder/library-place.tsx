// Where the next exercise from the open library goes: marked in the workout, or in a card.
import { cn } from "@composable-os/ui/lib/utils";
import { createContext, useContext, useEffect, useRef } from "react";
import type { ExerciseType, ProgramExercise } from "./model.ts";

export interface LibraryPlace {
  /** What is done there, like "Add exercise". */
  label: string;
  newType: ExerciseType;
  /** Whether a whole progression can go here. */
  progressions: boolean;
  onAdd: (exercise: ProgramExercise) => void;
  onClose: () => void;
  onSets: (key: string) => void;
}

export const PlaceContext = createContext<{
  /** Whether the library is open. */
  browsing: boolean;
  /** Opens it, searching for this. */
  onBrowse: (typed: string) => void;
  /** Takes the next exercises, until this is called. */
  onPlace: (place: { current: LibraryPlace }) => () => void;
}>({ browsing: false, onBrowse: () => undefined, onPlace: () => () => undefined });

export function PlaceMark({ place, className }: { place: LibraryPlace; className?: string }) {
  const { onPlace } = useContext(PlaceContext);
  const now = useRef(place);
  now.current = place;
  const mark = useRef<HTMLParagraphElement>(null);
  useEffect(() => onPlace(now), [onPlace]);
  // It stays in view as it moves down.
  useEffect(() => {
    mark.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
  return (
    <p
      ref={mark}
      data-place=""
      className={cn(
        "flex min-h-12 w-full scroll-my-6 items-center justify-center rounded-xl border-2 border-dashed border-foreground/40 px-3 text-sm font-medium",
        className,
      )}
    >
      The next one goes here
    </p>
  );
}
