// What makes several boxes one superset: the coloured left edge they share, and the rest under them.
import { cn } from "@composable-os/ui/lib/utils";
import { type ReactNode, useRef } from "react";
import { useHoldFill } from "./glide.ts";
import { FIELDS, fieldProblem, type ProgramExercise, readField } from "./model.ts";
import { NumberField } from "./number-field.tsx";
import { unevenText } from "./supersets.ts";

/** The left edge of a box, its corners cut to the box's own. */
function Edge({ corners, children }: { corners: string; children: ReactNode }) {
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 z-10 overflow-hidden", corners)}
    >
      {children}
    </span>
  );
}

/** One box's part of the coloured left edge that a superset's boxes share. */
export function Tie({ first, foot, faint }: { first: boolean; foot?: boolean; faint?: boolean }) {
  return (
    <Edge corners={cn(first && "rounded-t-xl", foot && "rounded-b-xl")}>
      <span
        data-tie=""
        className={cn(
          "absolute inset-y-0 left-0 w-1 bg-kind-teal transition-opacity duration-150",
          faint && "opacity-25",
        )}
      />
    </Edge>
  );
}

/** Fills down the card's left edge while another is held over it. Full, the two join. */
export function HoldLine({ hold, corners }: { hold: number | undefined; corners: string }) {
  const line = useRef<HTMLSpanElement>(null);
  useHoldFill(line, hold);
  return (
    <Edge corners={corners}>
      <span
        ref={line}
        data-holding={hold === undefined ? undefined : ""}
        className="absolute inset-y-0 left-0 w-1 origin-top [transform:scaleY(0)] bg-kind-teal"
      />
    </Edge>
  );
}

export function Rest({
  rest,
  exercises,
  onRest,
}: {
  rest: string;
  exercises: ProgramExercise[];
  onRest: (rest: string) => void;
}) {
  const uneven = unevenText(exercises);
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 rounded-b-xl border border-border bg-muted px-4 py-1.5 text-sm text-muted-foreground shadow-xs">
      <span>Rest</span>
      <NumberField
        label={`Rest after each round of ${exercises.map((x) => x.name).join(" and ")}`}
        typed="rest"
        value={rest}
        example={FIELDS.rest.example}
        hint={FIELDS.rest.hint}
        problem={(typed) => fieldProblem("rest", typed, "kg")}
        read={(typed) => readField("rest", typed, "kg")}
        onChange={onRest}
        className="h-8 w-16 bg-card px-1 text-foreground md:text-sm"
      />
      <span>after each round</span>
      {uneven ? <span className="ml-auto">{uneven}</span> : null}
    </div>
  );
}
