// The strip along the top of a block with a block type: what is set once for all of it.
import { Button } from "@composable-os/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";
import type { ReactNode } from "react";
import { type BlockSettings, intervalsTime, type Setting, settingOf } from "./block-types.ts";
import type { Block } from "./blocks.ts";
import { fieldProblem, MAX_SETS, readField } from "./model.ts";
import { NumberField } from "./number-field.tsx";

/** What a setting is called to a screen reader, and what may be typed in it. */
const TIMES = {
  time: { label: "Time in all", example: "10:00" },
  every: { label: "A set starts every", example: "1:00" },
  rest: { label: "Rest after each round", example: "1:30", optional: true },
  work: { label: "Work", example: "0:20" },
  off: { label: "Rest after each interval", example: "0:10", optional: true },
  cap: { label: "Time cap", example: "12:00", optional: true },
} satisfies Partial<Record<Setting, { label: string; example: string; optional?: boolean }>>;
const COUNTS = {
  rounds: { label: "How many rounds", example: "4", most: MAX_SETS },
  from: { label: "Reps in the first round", example: "1", most: 100 },
  to: { label: "Reps in the last round", example: "10", most: 100 },
  step: { label: "Reps between rounds", example: "1", most: 50 },
  first: { label: "Reps in the first minute", example: "1", most: 50 },
} satisfies Partial<Record<Setting, { label: string; example: string; most: number }>>;

const readCount = (typed: string, most: number) => {
  const text = typed.trim();
  const count = Number(text);
  return /^\d+$/.test(text) && count >= 1 && count <= most ? String(count) : null;
};

export function BlockStrip({
  block,
  exercises,
  onChange,
}: {
  block: Block;
  /** How many are under it. */
  exercises: number;
  onChange: (change: BlockSettings) => void;
}) {
  const field = (setting: keyof typeof TIMES | keyof typeof COUNTS) => {
    const time = setting in TIMES ? TIMES[setting as keyof typeof TIMES] : undefined;
    const count = COUNTS[setting as keyof typeof COUNTS];
    const { label, example } = time ?? count;
    const hint = time ? `Type a time, like ${example}` : `Type a number, 1 to ${count.most}`;
    return (
      <NumberField
        label={label}
        typed={time ? "time" : "count"}
        value={settingOf(block, setting)}
        example={example}
        hint={hint}
        problem={(typed) => {
          const wrong = time
            ? fieldProblem("time", typed, "kg")
            : typed.trim() && readCount(typed, count.most) === null;
          return wrong ? hint : undefined;
        }}
        read={(typed) => {
          if (!time) return readCount(typed, count.most);
          return typed.trim() || "optional" in time ? readField("time", typed, "kg") : null;
        }}
        onChange={(value) => onChange({ [setting]: value })}
        className="h-8 w-16 bg-card px-1 text-foreground md:text-sm"
      />
    );
  };
  const parts = (): ReactNode => {
    switch (block.type) {
      case "rounds":
        return (
          <>
            <Part>Rounds {field("rounds")}</Part>
            <Part>Rest {field("rest")} after each round</Part>
          </>
        );
      case "everyMinute":
        return (
          <>
            <Part>Every {field("every")}</Part>
            <Part>For {field("time")}</Part>
            {exercises > 1 ? (
              <Turns
                together={!!block.together}
                onTogether={(together) => onChange({ together })}
              />
            ) : null}
          </>
        );
      case "amrap":
        return (
          <>
            <Part>Time {field("time")}</Part>
            <Said>As many rounds as possible in the time</Said>
          </>
        );
      case "intervals":
        return (
          <>
            <Part>Rounds {field("rounds")}</Part>
            <Part>Work {field("work")}</Part>
            <Part>Rest {field("off")}</Part>
            <Said>{intervalsTime(block, exercises)} in all</Said>
          </>
        );
      case "forTime":
        return (
          <>
            <Part>Rounds {field("rounds")}</Part>
            <Part>Time cap {field("cap")}</Part>
            <Said>As fast as possible</Said>
          </>
        );
      case "practice":
        return (
          <>
            <Part>Time {field("time")}</Part>
            <Said>No set count</Said>
          </>
        );
      case "ladder":
        return (
          <>
            <Part>From {field("from")}</Part>
            <Part>To {field("to")} reps</Part>
            <Part>In steps of {field("step")}</Part>
          </>
        );
      case "deathBy":
        return (
          <>
            <Part>Starts at {field("first")} reps</Part>
            <Said>One more rep each minute, for as long as they fit</Said>
          </>
        );
      default:
        return null;
    }
  };
  return (
    <div
      data-numbers=""
      className={cn(
        "flex flex-wrap items-center gap-x-6 gap-y-1 rounded-t-xl border border-border bg-muted px-4 py-1.5 text-sm text-muted-foreground shadow-xs",
        exercises === 0 && "rounded-b-xl",
      )}
    >
      {parts()}
    </div>
  );
}

function Part({ children }: { children: ReactNode }) {
  return <span className="flex items-center gap-1.5">{children}</span>;
}

function Said({ children }: { children: ReactNode }) {
  return <span className="ml-auto phone:ml-0">{children}</span>;
}

function Turns({
  together,
  onTogether,
}: {
  together: boolean;
  onTogether: (together: boolean) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="ml-auto bg-card phone:ml-0">
          {together ? "All together" : "Take turns"}
          <ChevronDownIcon aria-hidden className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={together ? "together" : "turns"}
          onValueChange={(v) => onTogether(v === "together")}
        >
          <DropdownMenuRadioItem value="turns">
            <span>
              Take turns
              <span className="block text-muted-foreground">One exercise each time</span>
            </span>
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="together">
            <span>
              All together
              <span className="block text-muted-foreground">Every exercise each time</span>
            </span>
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
