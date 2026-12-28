// The ways a block is run, what is set once for all of it, and what that asks of its exercises.
import type { Round } from "./context.ts";
import { clock, secondsOf } from "./model.ts";

export type BlockType =
  | "rounds"
  | "everyMinute"
  | "amrap"
  | "intervals"
  | "forTime"
  | "practice"
  | "ladder"
  | "deathBy";

export const BLOCK_TYPES: Record<BlockType, { name: string; about: string }> = {
  rounds: { name: "Rounds", about: "The same exercises round after round" },
  everyMinute: { name: "Every minute", about: "A set starts on each minute (EMOM)" },
  amrap: { name: "AMRAP", about: "As many rounds as possible in the time" },
  intervals: { name: "Intervals", about: "Work and rest on a clock, like Tabata" },
  forTime: { name: "For time", about: "Done as fast as possible" },
  practice: { name: "Practice", about: "Time to work on a skill, with no set count" },
  ladder: { name: "Ladder", about: "The reps go up each round" },
  deathBy: { name: "Death by", about: "One more rep each minute, for as long as they fit" },
};

/** Set once for the whole block. Each is kept when the block type changes. */
export interface BlockSettings {
  /** How long it runs for. */
  time?: string;
  rounds?: string;
  /** After each round. */
  rest?: string;
  /** How often a set starts. */
  every?: string;
  /** Every exercise each time one starts. Without it they take turns. */
  together?: boolean;
  /** An interval, and the rest after it. */
  work?: string;
  off?: string;
  /** The longest it may take. */
  cap?: string;
  /** A ladder's reps, and the first minute's of a Death by. */
  from?: string;
  to?: string;
  step?: string;
  first?: string;
}

export type Setting = Exclude<keyof BlockSettings, "together">;

const FIRST: Record<Setting, string> = {
  time: "10:00",
  rounds: "3",
  rest: "1:30",
  every: "1:00",
  work: "0:20",
  off: "0:10",
  cap: "",
  from: "1",
  to: "10",
  step: "1",
  first: "1",
};
const FIRST_OF: Partial<Record<BlockType, Partial<Record<Setting, string>>>> = {
  // Tabata.
  intervals: { rounds: "8" },
  practice: { time: "15:00" },
};

type Typed = BlockSettings & { type?: BlockType | undefined };

export const settingOf = (block: Typed, setting: Setting): string =>
  block[setting] ?? (block.type && FIRST_OF[block.type]?.[setting]) ?? FIRST[setting];

/** All of a few, or the first ones and an end: "1, 2, 3 … 10". */
const some = (all: (string | number)[]) =>
  all.length <= 6 ? all.join(", ") : `${all.slice(0, 3).join(", ")} … ${all.at(-1)}`;

function rungs(block: Typed): number[] {
  const [from, to, step] = (["from", "to", "step"] as const).map((s) =>
    Number(settingOf(block, s)),
  ) as [number, number, number];
  const by = Math.max(1, step);
  // It can go down too.
  return Array.from({ length: Math.floor(Math.abs(to - from) / by) + 1 }, (_, i) =>
    to < from ? from - i * by : from + i * by,
  );
}

/** When one of a block's exercises has its turn: "minutes 1, 3, 5, 7, 9". */
function turns(block: Typed, at: number, of: number): string | undefined {
  if (of < 2 || block.together) return undefined;
  const every = secondsOf(settingOf(block, "every"));
  const starts = Array.from(
    { length: Math.floor(secondsOf(settingOf(block, "time")) / Math.max(1, every)) },
    (_, i) => i * every,
  ).filter((_, i) => i % of === at);
  if (starts.length === 0) return "no turn in this time";
  if (every % 60) return `at ${some(starts.map(clock))}`;
  return `${starts.length === 1 ? "minute" : "minutes"} ${some(starts.map((s) => s / 60 + 1))}`;
}

/** What the block asks of the exercise at this place; nothing without a block type. */
export function roundOfBlock(block: Typed, at: number, of: number): Round | undefined {
  const first = Number(settingOf(block, "first"));
  switch (block.type) {
    case undefined:
      return undefined;
    case "rounds":
    case "forTime":
      return { count: Number(settingOf(block, "rounds")) };
    case "everyMinute":
      return { when: turns(block, at, of) };
    case "ladder":
      return { reps: some(rungs(block)) };
    case "deathBy":
      return { reps: `${first}, ${first + 1}, ${first + 2} …` };
    case "intervals":
    case "practice":
      return { open: true };
    default:
      return {};
  }
}

/** How long the intervals take, through every exercise in every round. */
export const intervalsTime = (block: Typed, exercises: number): string =>
  clock(
    Number(settingOf(block, "rounds")) *
      Math.max(1, exercises) *
      (secondsOf(settingOf(block, "work")) + secondsOf(settingOf(block, "off") || "0:00")),
  );

/** The block type and its main setting, on a closed workout. */
export function typeText(block: Typed): string | undefined {
  const at = (setting: Setting) => settingOf(block, setting);
  const rounds = `${at("rounds")} ${at("rounds") === "1" ? "round" : "rounds"}`;
  switch (block.type) {
    case undefined:
      return undefined;
    case "rounds":
      return rounds;
    case "forTime":
      return `${rounds} for time`;
    case "everyMinute":
      return `Every ${at("every") === "1:00" ? "minute" : at("every")} for ${at("time")}`;
    case "intervals":
      return `${rounds} of ${at("work")}${at("off") ? ` on, ${at("off")} off` : ""}`;
    case "ladder":
      return `Ladder ${at("from")} to ${at("to")}`;
    case "deathBy":
      return BLOCK_TYPES.deathBy.name;
    default:
      return `${BLOCK_TYPES[block.type].name} ${at("time")}`;
  }
}
