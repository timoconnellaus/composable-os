// The strip along the top of a block with a block type.
import { cn } from "@composable-os/ui/lib/utils";
import type { ReactNode } from "react";
import { type Block, FIRST_TIME } from "./blocks.ts";
import { FIELDS, fieldProblem, MAX_SETS, readField } from "./model.ts";
import { NumberField } from "./number-field.tsx";

const TIME_HINT = "Type a time, like 10:00 or 10 min";
const ROUNDS_HINT = `Type a number, 1 to ${MAX_SETS}`;
const BOX = "h-8 w-16 px-1 text-foreground md:text-sm";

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
