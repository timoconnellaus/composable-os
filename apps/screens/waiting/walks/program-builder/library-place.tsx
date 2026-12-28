// Where the next exercise from the open library goes: marked in the workout, or in a card.
import { cn } from "@composable-os/ui/lib/utils";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { GLIDE } from "./glide.ts";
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
  /** The workout it is in. */
  workout?: string | undefined;
}

/** The workout that what is drawn here is in. */
export const WorkoutContext = createContext<string | undefined>(undefined);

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
  const [added, setAdded] = useState(0);
  const workout = useContext(WorkoutContext);
  const now = useRef(place);
  now.current = {
    ...place,
    workout,
    onAdd: (x) => {
      place.onAdd(x);
      setAdded((n) => n + 1);
    },
  };
  useEffect(() => onPlace(now), [onPlace]);
  return <Mark after={added} className={className} />;
}

export function Mark({
  after,
  className,
}: {
  /** How many stand before it, so it stays in view as it moves down. */
  after: number;
  className?: string | undefined;
}) {
  const mark = useRef<HTMLParagraphElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: it moves when there is one more before it
  useEffect(() => {
    // Once it has glided there.
    const wait = setTimeout(
      () => mark.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      GLIDE + 20,
    );
    return () => clearTimeout(wait);
  }, [after]);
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
