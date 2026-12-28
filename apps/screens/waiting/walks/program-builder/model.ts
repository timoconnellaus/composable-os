// An exercise in a program, as the business requirements describe it: its type, its sets and the
// fields each set has.
export type ExerciseType = "weight-reps" | "reps" | "time" | "distance";
export type Asks = Partial<Record<Field, string>>;
export type SetType = "normal" | "warm-up" | "drop";
/** What the gym weighs in. */
export type WeightUnit = "kg" | "lb";
export type Field = "weight" | "percent" | "reps" | "distance" | "time" | "rpe" | "tempo" | "rest";

/** What a set asks for. A field left out of it is left to whoever trains. */
export type ProgramSet = { id: number; type: SetType } & Partial<Record<Field, string>>;

export interface ProgramExercise {
  /** Its own for good, wherever it is moved and whatever it is called. */
  key: string;
  /** Which exercise it is, where its key is not that one's: what someone has done goes by it. */
  exercise?: string;
  name: string;
  type: ExerciseType;
  /** Its two moves, in the order they are done: a squat goes down then up, a pull-up up then down. */
  moves: [first: string, second: string];
  /** The fields somebody added. Each keeps its numbers while it is off. */
  added: Field[];
  /** Words for the member. */
  note?: string;
  /** Words only coaches see. */
  coachNote?: string;
  /** Written by the member's physio or dietitian, never here. */
  clinicianNotes?: { text: string; by: string }[];
  sets: ProgramSet[];
  /** What each round asks for, once that was typed in a block with a block type. */
  rounds?: Asks[];
  /** A progression: its levels, easiest first. What it asks for is then theirs. */
  levels?: ProgramExercise[];
  /** Of a progression in a program for one person: the key of the level the coach picked. */
  pick?: string;
  /** Of a level that is more than one exercise. Its own sets then don't count. */
  parts?: Parts;
}

/** The exercises of a level that is more than one: all done together, or one of them chosen. */
export interface Parts {
  as: "superset" | "alternatives";
  /** After each round of a superset. */
  rest: string;
  exercises: ProgramExercise[];
}

/** What someone's history of it is kept under. */
export const pastKey = (x: ProgramExercise) => x.exercise ?? x.key;

/** Across the card, always in this order. */
const ORDER: Field[] = ["weight", "percent", "reps", "distance", "time", "rpe", "tempo", "rest"];

export const TYPES: Record<ExerciseType, { name: string; always: Field[]; extra: Field[] }> = {
  "weight-reps": {
    name: "Weight and reps",
    always: ["weight", "reps"],
    extra: ["percent", "rpe", "tempo", "rest"],
  },
  reps: { name: "Reps", always: ["reps"], extra: ["weight", "rpe", "tempo", "rest"] },
  time: { name: "Time", always: ["time"], extra: ["weight", "rpe", "rest"] },
  distance: { name: "Distance", always: ["distance"], extra: ["weight", "time", "rpe", "rest"] },
};

export const FIELDS: Record<Field, { head: string; name: string; example: string; hint: string }> =
  {
    weight: {
      head: "Weight",
      name: "Weight",
      example: "60",
      hint: "Type a weight, like 60 or 20–30",
    },
    percent: {
      head: "% 1RM",
      name: "% of 1RM",
      example: "75",
      hint: "Type a percentage, like 75 or 70–80",
    },
    reps: { head: "Reps", name: "Reps", example: "8", hint: "Type reps, like 8, 8–12 or max" },
    distance: {
      head: "Metres",
      name: "Distance",
      example: "200",
      hint: "Type metres, like 200",
    },
    time: { head: "Time", name: "Time", example: "0:30", hint: "Type a time, like 0:30" },
    rpe: { head: "RPE", name: "RPE", example: "8", hint: "Type 1 to 10, like 8 or 7–8" },
    tempo: {
      head: "Tempo",
      name: "Tempo",
      example: "3010",
      hint: "Type all four counts",
    },
    rest: { head: "Rest", name: "Rest", example: "1:30", hint: "Type a time, like 1:30" },
  };

/** A tempo's four counts, in seconds, in the order the exercise is done. */
export const tempoCounts = ([first, second]: ProgramExercise["moves"]) => [
  { id: "first", name: first },
  { id: "first-pause", name: "Pause" },
  { id: "second", name: second },
  { id: "second-pause", name: "Pause" },
];
const COUNTS = 4;

/** An example that lowers slowly, whichever way the exercise starts. */
export const tempoExample = ([first]: ProgramExercise["moves"]) =>
  first === "Down" ? "3010" : "1030";

/** Whether a character can stand at this place in a tempo: a move can be an X, a pause can't. */
export const fitsTempo = (char: string, at: number): boolean =>
  /\d/.test(char) || (at % 2 === 0 && char.toLowerCase() === "x");

/** What already can't be right in a tempo being typed. One that is only unfinished is fine. */
function tempoProblem(typed: string): string | undefined {
  const chars = [...typed.trim()];
  if (chars.some((c) => !/[\dx]/i.test(c))) return "Only numbers or X";
  if (chars.length > COUNTS) return "Only four counts";
  return chars.every(fitsTempo) ? undefined : "A pause can't be X";
}

export const MAX_SETS = 20;

export const fieldsOf = (x: ProgramExercise): Field[] =>
  ORDER.filter(
    (f) =>
      TYPES[x.type].always.includes(f) || (TYPES[x.type].extra.includes(f) && x.added.includes(f)),
  );

/** What each round asks for, of as many as there are. One more asks for what the last one does. */
export function roundsOf(x: ProgramExercise, count = 1): Asks[] {
  const asked = askedOf(x);
  return Array.from({ length: count }, (_, i) => asked[i] ?? asked.at(-1) ?? {});
}

function askedOf(x: ProgramExercise): Asks[] {
  if (x.rounds) return x.rounds;
  const normal = x.sets.filter((s) => s.type === "normal");
  return (normal.length > 0 ? normal : x.sets).map(({ id: _, type: __, ...asks }) => asks);
}

/** The rounds changed, with any past the last one kept for when there are more again. */
export const withRounds = (x: ProgramExercise, rounds: Asks[]): ProgramExercise => ({
  ...x,
  rounds: [...rounds, ...askedOf(x).slice(rounds.length)],
});

/** The one thing every round asks for, or each round's in order: "10, 8, 6". */
function acrossRounds(rounds: Asks[], f: Field): string {
  const each = rounds.map((r) => r[f] ?? "");
  const same = each.every((v) => v === each[0]);
  return same ? (each[0] ?? "") : each.map((v) => v || "–").join(", ");
}

/** The rest is between sets, so a round has none. */
export const roundFieldsOf = (x: ProgramExercise) => fieldsOf(x).filter((f) => f !== "rest");

/** "8 reps at 60 kg", or "10, 8, 6 reps at 60 kg": what the rounds ask for. */
export function roundText(x: ProgramExercise, unit: WeightUnit, count?: number): string {
  const rounds = roundsOf(x, count);
  const shown = roundFieldsOf(x);
  const asks = Object.fromEntries(shown.map((f) => [f, acrossRounds(rounds, f)]));
  return askText({ ...x, added: x.added.filter((f) => f !== "rest") }, asks, unit) || "–";
}

/** The sets in the order they are done, those in a row that ask for the same put together. */
export function setGroups(x: ProgramExercise): { set: ProgramSet; count: number }[] {
  const shown = fieldsOf(x);
  const groups: { set: ProgramSet; count: number }[] = [];
  for (const set of x.sets) {
    const last = groups.at(-1);
    if (last?.set.type === set.type && shown.every((f) => (last.set[f] ?? "") === (set[f] ?? "")))
      last.count += 1;
    else groups.push({ set, count: 1 });
  }
  return groups;
}

/** A group as a coach writes it: "3 × 8 at 60 kg, RPE 8". What is empty is left out. */
export const groupText = (
  x: ProgramExercise,
  { set, count }: ReturnType<typeof setGroups>[number],
  unit: WeightUnit,
) => askText(x, set, unit, count);

function askText(
  x: ProgramExercise,
  asks: Partial<Record<Field, string>>,
  unit: WeightUnit,
  count?: number,
): string {
  const shown = fieldsOf(x);
  const of = (f: Field) => (shown.includes(f) ? asks[f] || undefined : undefined);
  const amount = of("reps") ?? (of("distance") && `${of("distance")} m`) ?? of("time");
  const load = [
    of("weight") && `${of("weight")} ${unit}`,
    of("percent") && `${of("percent")}% of 1RM`,
  ]
    .filter(Boolean)
    .join(", ");
  const sets = `${count} ${count === 1 ? "set" : "sets"}`;
  const start =
    count === undefined
      ? of("reps")
        ? `${amount} reps`
        : (amount ?? "")
      : amount
        ? `${count} × ${amount}`
        : sets;
  return [
    load ? `${start} at ${load}` : start,
    of("rpe") && `RPE ${of("rpe")}`,
    of("tempo") && `tempo ${of("tempo")}`,
    of("rest") && `rest ${of("rest")}`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** "5 levels, Tuck to Full". */
export function levelsText(levels: ProgramExercise[]): string {
  const first = levels[0]?.name;
  const last = levels.at(-1)?.name;
  const count = `${levels.length} ${levels.length === 1 ? "level" : "levels"}`;
  return levels.length > 1 && first && last ? `${count} · ${first} to ${last}` : count;
}

/** One set that was done: "8 at 57.5 kg". */
export function setText(
  set: Partial<Record<Field, string>>,
  type: ExerciseType,
  unit: WeightUnit,
): string {
  if (type === "time") return set.time ?? "";
  if (type === "distance") return `${set.distance} m`;
  return type === "reps" ? `${set.reps} reps` : `${set.reps} at ${set.weight} ${unit}`;
}

/** 1, 2, 3 for the normal sets; W and D for the others. */
export function setLabels(sets: ProgramSet[]): string[] {
  let n = 0;
  return sets.map((s) => (s.type === "warm-up" ? "W" : s.type === "drop" ? "D" : String(++n)));
}

const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** `1:30`, `90` (seconds) or `2 min`, as a clock; null when it is none of them. */
function readTime(text: string): string | null {
  const parts = text.match(/^(\d{1,3}):([0-5]\d)$/);
  if (parts) return clock(Number(parts[1]) * 60 + Number(parts[2]));
  const one = text.match(/^(\d{1,4})\s*(s|secs?|seconds?|m|mins?|minutes?)?$/);
  if (!one || Number(one[1]) === 0) return null;
  return clock(Number(one[1]) * (one[2]?.startsWith("m") ? 60 : 1));
}

/** What a number may be: its limits, the steps it goes up in, and the unit that may follow it. */
interface Limits {
  least: number;
  most: number;
  step: number;
  steps: string;
  unit: string;
}
const LIMITS: Record<WeightUnit | "percent" | "reps" | "distance" | "rpe", Limits> = {
  lb: { least: 0, most: 1100, step: 0.5, steps: "Goes up in steps of 0.5", unit: "lb" },
  kg: { least: 0, most: 500, step: 0.25, steps: "Goes up in steps of 0.25", unit: "kg" },
  percent: { least: 1, most: 120, step: 1, steps: "Only whole numbers", unit: "%" },
  reps: { least: 1, most: 999, step: 1, steps: "Only whole numbers", unit: "reps" },
  distance: { least: 1, most: 50000, step: 1, steps: "Only whole metres", unit: "m" },
  rpe: { least: 1, most: 10, step: 0.5, steps: "Only whole or half numbers", unit: "" },
};
const onStep = (text: string, step: number) => (Number(text) / step) % 1 === 0;

/** One number, or two as a range, each inside the limits. */
function readNumber(typed: string, { least, most, step, unit }: Limits): string | null {
  const text = unit && typed.endsWith(unit) ? typed.slice(0, -unit.length).trim() : typed;
  const parts = text.split(/\s*(?:-|–|to)\s*/);
  if (parts.length > 2 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p) || !onStep(p, step)))
    return null;
  const numbers = parts.map(Number).sort((a, b) => a - b);
  if (numbers.some((n) => n < least || n > most)) return null;
  return [...new Set(numbers)].join("–");
}

/** What already can't be right in a number being typed; nothing when more typing could finish it. */
function numberProblem(typed: string, hint: string, limits: Limits): string | undefined {
  const { most, step, steps, unit } = limits;
  const parts = typed.match(/^(\d+(?:\.\d*)?)(?:\s*(?:-|–|to?)\s*(\d+(?:\.\d*)?)?)?\s*([a-z%]*)$/);
  if (!parts || !unit.startsWith(parts[3] ?? "")) return hint;
  for (const number of [parts[1], parts[2]]) {
    if (!number) continue;
    if (Number(number) > most) return `${most} at most`;
    if (number.includes(".") && step === 1) return steps;
    // 2.2 is on its way to 2.25.
    if (!onStep(number, step) && !onStep(`${number}5`, step)) return steps;
  }
  return undefined;
}

const TIME_UNITS = ["seconds", "secs", "minutes", "mins"];

/** What already can't be right in a field being typed, in words. */
export function fieldProblem(field: Field, typed: string, unit: WeightUnit): string | undefined {
  const text = typed.trim().toLowerCase();
  const { hint } = FIELDS[field];
  if (text === "") return undefined;
  switch (field) {
    case "tempo":
      return tempoProblem(typed);
    case "time":
    case "rest": {
      if (/^\d{1,3}:([0-5]\d?)?$/.test(text)) return undefined;
      const after = text.match(/^\d{1,4}\s*([a-z]*)$/)?.[1];
      return after !== undefined && TIME_UNITS.some((u) => u.startsWith(after)) ? undefined : hint;
    }
    case "reps":
      return "max".startsWith(text) ? undefined : numberProblem(text, hint, LIMITS.reps);
    case "weight":
      return numberProblem(text, hint, LIMITS[unit]);
    default:
      return numberProblem(text, hint, LIMITS[field]);
  }
}

/** What was typed in a field, as it is kept; null when it can't be read. */
export function readField(field: Field, typed: string, unit: WeightUnit): string | null {
  const text = typed.trim().toLowerCase();
  if (text === "") return "";
  switch (field) {
    case "weight":
      return readNumber(text, LIMITS[unit]);
    case "percent":
      return readNumber(text, LIMITS.percent);
    case "reps":
      return text === "max" ? "max" : readNumber(text, LIMITS.reps);
    case "distance":
      return readNumber(text, LIMITS.distance);
    case "rpe":
      return readNumber(text, LIMITS.rpe);
    case "tempo":
      return /^[\dx]\d[\dx]\d$/.test(text) ? text.toUpperCase() : null;
    case "time":
    case "rest":
      return readTime(text);
  }
}

const example = (
  name: string,
  moves: ProgramExercise["moves"],
  weight: string,
  reps: string,
): ProgramExercise => ({
  key: name,
  name,
  type: "weight-reps",
  moves,
  added: [],
  sets: [1, 2, 3].map((id) => ({ id, type: "normal", weight, reps, time: "0:30" })),
});
const progression = (name: string, levels: [name: string, time: string][]): ProgramExercise => ({
  ...example(name, ["Up", "Down"], "", ""),
  type: "time",
  levels: levels.map(([level, time], i) => ({
    key: `${name} ${i + 1}`,
    name: level,
    type: "time",
    moves: ["Up", "Down"],
    added: [],
    sets: [1, 2, 3].map((id) => ({ id, type: "normal", weight: "", reps: "8", time })),
  })),
});
const part = (
  key: string,
  name: string,
  type: ExerciseType,
  amount: Partial<ProgramSet>,
): ProgramExercise => ({
  ...{ key, name, type, moves: ["Up", "Down"], added: [] },
  sets: [1, 2, 3].map((id) => ({ id, type: "normal", reps: "8", time: "0:30", ...amount })),
});
const handstand = progression("Handstand", [
  ["Chest to wall", "0:40"],
  ["Heels to wall", "0:30"],
  ["Freestanding", "0:15"],
]);
const PARTS: Parts[] = [
  {
    as: "superset",
    rest: "1:30",
    exercises: [
      part("Chest to wall hold", "Chest to wall hold", "time", { time: "0:40" }),
      part("Handstand shrugs", "Handstand shrugs", "reps", { reps: "10" }),
    ],
  },
  {
    as: "alternatives",
    rest: "",
    exercises: [
      part("Heels to wall hold", "Heels to wall hold", "time", { time: "0:30" }),
      part("Wall walks", "Wall walks", "reps", { reps: "4" }),
    ],
  },
];
handstand.levels = handstand.levels?.map((l, i) => ({
  ...l,
  ...(PARTS[i] ? { parts: PARTS[i] } : {}),
}));
export const EXERCISES: ProgramExercise[] = [
  {
    ...example("Back squat", ["Down", "Up"], "60", "8"),
    note: "Keep your heels down and your chest up.",
    coachNote:
      "Show it from the side first, then have everyone do five with just the bar. Watch for knees falling in on the way up. Anyone who can’t keep their heels down can stand on small plates.",
  },
  {
    ...example("Overhead press", ["Up", "Down"], "30", "8"),
    coachNote: "Start with the light bars.",
    clinicianNotes: [
      { text: "No overhead pressing on the left shoulder.", by: "Robin Hale, physio" },
    ],
  },
  example("Seated row", ["Pull", "Return"], "40", "10"),
  {
    ...example("Romanian deadlift", ["Down", "Up"], "50", "10"),
    parts: {
      as: "alternatives",
      rest: "",
      exercises: [
        {
          ...example("Romanian deadlift", ["Down", "Up"], "50", "10"),
          key: "Romanian deadlift 1",
          exercise: "Romanian deadlift",
        },
        example("Single-leg deadlift", ["Down", "Up"], "", "10"),
      ],
    },
  },
  {
    ...progression("Front lever", [
      ["Tuck", "0:15"],
      ["Advanced tuck", "0:12"],
      ["One leg", "0:10"],
      ["Straddle", "0:08"],
      ["Full", "0:05"],
    ]),
    pick: "Front lever 4",
  },
  handstand,
];

/** What a made-up AMRAP goes round. */
export const FINISHER: ProgramExercise[] = [
  { ...example("Pull-up", ["Up", "Down"], "", "5"), type: "reps" },
  { ...example("Push-up", ["Down", "Up"], "", "10"), type: "reps" },
  {
    ...example("Run", ["Down", "Up"], "", ""),
    type: "distance",
    sets: [{ id: 1, type: "normal", distance: "200" }],
  },
];

/** What a made-up circuit does each round. */
export const CIRCUIT: ProgramExercise[] = [
  {
    ...example("Goblet squat", ["Down", "Up"], "20", "10"),
    rounds: ["10", "8", "6", "6"].map((reps) => ({ weight: "20", reps })),
  },
  { ...example("Ring row", ["Up", "Down"], "", "10"), type: "reps" },
  {
    ...example("Plank", ["Down", "Up"], "", ""),
    type: "time",
    sets: [{ id: 1, type: "normal", time: "0:30" }],
  },
];
