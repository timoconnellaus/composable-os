// What an exercise asks for each round, in a block with a block type: one line, and no sets.
import { cn } from "@composable-os/ui/lib/utils";
import { useContext, useRef } from "react";
import { type BLOCK_TYPES, FIRST_TIME, type Timed } from "./blocks.ts";
import { WeightUnitContext } from "./context.ts";
import {
  FIELDS,
  type Field,
  fieldProblem,
  type ProgramExercise,
  readField,
  roundFieldsOf,
  roundOf,
  tempoExample,
} from "./model.ts";
import { NumberField } from "./number-field.tsx";

const TIME_HINT = "Type a time, like 10:00 or 10 min";
const BOX = "h-8 w-16 px-1 text-foreground md:text-sm";

export function RoundFields({
  exercise,
  onChange,
  className,
}: {
  exercise: ProgramExercise;
  onChange: (change: Partial<ProgramExercise>) => void;
  className?: string;
}) {
  const unit = useContext(WeightUnitContext);
  const line = useRef<HTMLSpanElement>(null);
  const round = roundOf(exercise);
  /** To the same place on the line above or below. */
  const step = (at: number, by: 1 | -1) => {
    const lines = [...document.querySelectorAll("[data-round]")];
    const boxes = lines[lines.indexOf(line.current as Element) + by]?.querySelectorAll("input");
    boxes?.[Math.min(at, boxes.length - 1)]?.focus();
  };
  const after: Partial<Record<Field, string>> = {
    ...{ weight: unit, percent: "%", reps: "reps", distance: "m" },
  };
  return (
    <span
      ref={line}
      data-round=""
      className={cn(
        "relative z-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground",
        className,
      )}
    >
      {roundFieldsOf(exercise).map((f, i) => (
        <span key={f} className="flex items-center gap-1.5">
          {f in after || f === "time" ? null : FIELDS[f].head}
          <NumberField
            label={`${FIELDS[f].name} each round of ${exercise.name}`}
            value={round[f] ?? ""}
            example={f === "tempo" ? tempoExample(exercise.moves) : FIELDS[f].example}
            hint={FIELDS[f].hint}
            problem={(typed) => fieldProblem(f, typed, unit)}
            read={(typed) => readField(f, typed, unit)}
            onChange={(value) => onChange({ round: { ...round, [f]: value } })}
            onStep={(by) => step(i, by)}
            className={cn(BOX, "bg-muted")}
          />
          {/* As wide with any unit, so the boxes line up. */}
          <span className="min-w-7">{after[f]}</span>
        </span>
      ))}
    </span>
  );
}

/** Along the top of the block's box: how long it runs for. */
export function Clock({
  of,
  block,
  alone,
  onTime,
}: {
  of: (typeof BLOCK_TYPES)[keyof typeof BLOCK_TYPES];
  block: Timed;
  /** Nothing under it yet. */
  alone: boolean;
  onTime: (time: string) => void;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-1.5 rounded-t-xl border border-border bg-muted px-4 py-1.5 text-sm text-muted-foreground shadow-xs",
        alone && "rounded-b-xl",
      )}
    >
      <span>Time</span>
      <NumberField
        label={`Time for the ${of.name}`}
        value={block.time ?? FIRST_TIME}
        example={FIRST_TIME}
        hint={TIME_HINT}
        problem={(typed) => fieldProblem("time", typed, "kg") && TIME_HINT}
        read={(typed) => readField("time", typed, "kg")}
        onChange={onTime}
        className={cn(BOX, "bg-card")}
      />
      <span className="ml-auto phone:ml-0">{of.what}</span>
    </div>
  );
}
