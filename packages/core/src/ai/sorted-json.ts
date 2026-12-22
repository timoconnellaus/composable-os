// JSON with every object's keys in order, to compare two values by content: a JSON value read
// back from Postgres's jsonb has its keys in jsonb's order (shortest first), not the order they
// were written in, so `JSON.stringify(a) === JSON.stringify(b)` says "changed" when nothing did.

/** `value` as JSON with every object's keys sorted (undefined for undefined, as JSON.stringify). */
export function sortedJson(value: unknown): string | undefined {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => sortedJson(v) ?? "null").join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${sortedJson(v)}`).join(",")}}`;
}

/** Are two values the same by content? Null and undefined are the same thing here. */
export const sameJson = (a: unknown, b: unknown): boolean =>
  sortedJson(a ?? null) === sortedJson(b ?? null);
