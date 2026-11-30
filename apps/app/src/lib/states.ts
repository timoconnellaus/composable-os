// The states an edit may move a record to (ADR 1003, ADR 0425): the host's declared moves, read
// so a form never offers a state the host would refuse (U3).

/**
 * An object's state field and the states a record may be in after an edit: where it is, and each
 * declared move from there that staff make (`by` lists `staff`). Null for an object with no states.
 */
export function stateMoves(
  info: { states: Record<string, unknown> | null } | null | undefined,
  values: Record<string, unknown>,
): { field: string; to: string[] } | null {
  const states = info?.states as
    | {
        field: string;
        initial: string;
        moves: { from: string | readonly string[]; to: string; by: readonly string[] }[];
      }
    | null
    | undefined;
  if (!states) return null;
  const here = typeof values[states.field] === "string" ? (values[states.field] as string) : null;
  const at = here ?? states.initial;
  const to = [at];
  for (const move of states.moves) {
    const from = typeof move.from === "string" ? [move.from] : move.from;
    if (from.includes(at) && move.by.includes("staff") && !to.includes(move.to)) to.push(move.to);
  }
  return { field: states.field, to };
}
