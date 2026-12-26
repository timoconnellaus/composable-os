// Ages in words and numbers (stage 144, ADR 2041), with nothing else: the host, a pack's tools and
// the apps' screens all say them the same way, and an app takes no schema with it.

export type AgeUnit = "years" | "months";

/** Ages as they are read from a record. */
export interface AgeRange {
  from: number | null;
  to: number | null;
  in: AgeUnit;
}

/** A record's ages from its three values, or null when it is for everyone. */
export function ageRange(from: unknown, to: unknown, unit: unknown): AgeRange | null {
  const whole = (value: unknown) => {
    const n = typeof value === "string" && value.trim() ? Number(value) : value;
    return typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  };
  const range = { from: whole(from), to: whole(to), in: unit === "months" ? "months" : "years" };
  return range.from === null && range.to === null ? null : (range as AgeRange);
}

/** Ages in words, as they stand on their own: "Ages 6 to 12", "16 and over", "12 and under". */
export function ageWords(range: AgeRange | null): string | null {
  if (!range) return null;
  const words = agePhrase(range);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Ages in words inside a sentence, after "for": "ages 6 to 12", "18 and over". */
export function agePhrase(range: AgeRange): string {
  const { from, to } = range;
  const unit = range.in === "months" ? " months" : "";
  if (from !== null && to !== null) {
    if (from === to) return unit ? `${from}${unit}` : `age ${from}`;
    return unit ? `${from} to ${to}${unit}` : `ages ${from} to ${to}`;
  }
  return from !== null ? `${from}${unit} and over` : `${to}${unit} and under`;
}

/** Whether an age (in the range's own unit) is within it. */
export function withinAges(range: AgeRange, age: number): boolean {
  return (range.from === null || age >= range.from) && (range.to === null || age <= range.to);
}
