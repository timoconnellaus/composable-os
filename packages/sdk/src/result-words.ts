// What a test's result is measured in and how a person reads one (stage 172), shared by the packs
// that keep results and those that show them (a challenge's board, stage 184). Pure: no schema.

/** How a test is measured. A whole workout's result is a `time` or `rounds`. */
export const RESULT_MEASURES = ["weight", "reps", "time", "distance", "rounds", "score"] as const;
export type ResultMeasure = (typeof RESULT_MEASURES)[number];

/** The reps one round counts for in a kept value, so more rounds always beat more reps. */
export const ROUND = 1000;
/** Rounds and reps as one number that sorts, and back. */
export const roundsValue = (rounds: number, reps: number) => rounds * ROUND + reps;
export const roundsOf = (value: number) => ({
  rounds: Math.floor(value / ROUND),
  reps: Math.round(value % ROUND),
});

export const plain = (n: number) => String(Math.round(n * 100) / 100);

/** 522 → 8:42; 3725 → 1:02:05; 41.5 → 0:41.5. */
export function clock(seconds: number): string {
  const tenths = Math.round(seconds * 10);
  const whole = Math.floor(tenths / 10);
  const rest = tenths % 10 ? `.${tenths % 10}` : "";
  const two = (n: number) => String(n).padStart(2, "0");
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const tail = `${two(whole % 60)}${rest}`;
  return hours ? `${hours}:${two(minutes)}:${tail}` : `${minutes}:${tail}`;
}

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** A result as a person reads it: 8:42, 7 rounds + 12 reps, 102.5 kg. */
export function resultText(measure: ResultMeasure, value: number): string {
  if (measure === "time") return clock(value);
  if (measure === "weight") return `${plain(value)} kg`;
  if (measure === "reps") return count(value, "rep");
  if (measure === "distance") return `${plain(value)} m`;
  if (measure === "score") return plain(value);
  const { rounds, reps } = roundsOf(value);
  return reps ? `${count(rounds, "round")} + ${count(reps, "rep")}` : count(rounds, "round");
}
