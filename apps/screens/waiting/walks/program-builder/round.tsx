// What an exercise asks for each round, in a block with a block type: one line, and no sets.
import { cn } from "@composable-os/ui/lib/utils";
import { type ReactNode, useContext, useRef } from "react";
import { type Block, FIRST_TIME } from "./blocks.ts";
import { RoundContext, WeightUnitContext } from "./context.ts";
import {
  acrossRounds,
  FIELDS,
  type Field,
  fieldProblem,
  MAX_SETS,
  type ProgramExercise,
  readField,
  roundFieldsOf,
  roundsOf,
  tempoExample,
  withRounds,
} from "./model.ts";
import { NumberField } from "./number-field.tsx";

const TIME_HINT = "Type a time, like 10:00 or 10 min";
const ROUNDS_HINT = `Type a number, 1 to ${MAX_SETS}`;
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
  const rounds = roundsOf(exercise, useContext(RoundContext)?.count);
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
        "pointer-events-none relative z-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground",
        className,
      )}
    >
      {roundFieldsOf(exercise).map((f, i) => {
        const { same, text } = acrossRounds(rounds, f);
        return (
          <span key={f} className="flex items-center gap-1.5">
            {f in after || f === "time" ? null : FIELDS[f].head}
            {same ? (
              <NumberField
                label={`${FIELDS[f].name} each round of ${exercise.name}`}
                value={text}
                example={f === "tempo" ? tempoExample(exercise.moves) : FIELDS[f].example}
                hint={FIELDS[f].hint}
                problem={(typed) => fieldProblem(f, typed, unit)}
                read={(typed) => readField(f, typed, unit)}
                onChange={(value) =>
                  onChange(
                    withRounds(
                      exercise,
                      rounds.map((r) => ({ ...r, [f]: value })),
                    ),
                  )
                }
                onStep={(by) => step(i, by)}
                className={cn(BOX, "pointer-events-auto bg-muted")}
              />
            ) : (
              // They are changed round by round, in the open card.
              <span className="font-semibold text-foreground tabular-nums">{text}</span>
            )}
            {/* As wide with any unit, so the boxes line up. */}
            <span className="min-w-7">{after[f]}</span>
          </span>
        );
      })}
    </span>
  );
}

const readRounds = (typed: string) => {
  const text = typed.trim();
  const count = Number(text);
  return /^\d+$/.test(text) && count >= 1 && count <= MAX_SETS ? String(count) : null;
};

/** Along the top of the block's box: what is set once for all of it. */
export function BlockStrip({
  block,
  alone,
  onChange,
}: {
  block: Block;
  /** Nothing under it yet. */
  alone: boolean;
  onChange: (change: Partial<Block>) => void;
}) {
  const time = (field: "time" | "rest", label: string, example: string, hint: string) => (
    <NumberField
      label={label}
      value={block[field] ?? example}
      example={example}
      hint={hint}
      problem={(typed) => fieldProblem(field, typed, "kg") && hint}
      read={(typed) => readField(field, typed, "kg")}
      onChange={(value) => onChange({ [field]: value })}
      className={cn(BOX, "bg-card")}
    />
  );
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-6 gap-y-1 rounded-t-xl border border-border bg-muted px-4 py-1.5 text-sm text-muted-foreground shadow-xs",
        alone && "rounded-b-xl",
      )}
    >
      {block.type === "rounds" ? (
        <>
          <Setting name="Rounds">
            <NumberField
              label="How many rounds"
              value={block.rounds ?? "1"}
              example="4"
              hint={ROUNDS_HINT}
              problem={(typed) =>
                typed.trim() && readRounds(typed) === null ? ROUNDS_HINT : undefined
              }
              read={readRounds}
              onChange={(rounds) => onChange({ rounds })}
              className={cn(BOX, "bg-card")}
            />
          </Setting>
          <Setting name="Rest">
            {time("rest", "Rest after each round", FIELDS.rest.example, FIELDS.rest.hint)}
            <span>after each round</span>
          </Setting>
        </>
      ) : (
        <>
          <Setting name="Time">{time("time", "Time for the AMRAP", FIRST_TIME, TIME_HINT)}</Setting>
          <span className="ml-auto phone:ml-0">As many rounds as possible in the time</span>
        </>
      )}
    </div>
  );
}

function Setting({ name, children }: { name: string; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span>{name}</span>
      {children}
    </span>
  );
}
