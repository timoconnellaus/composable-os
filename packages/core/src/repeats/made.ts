// The seam between making a record (operations/record-create.ts) and the `repeats` behaviour's
// operations, which make records themselves: they register here, so neither imports the other.
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import type { Mover } from "../records/transitions.ts";

type Values = Record<string, unknown>;
type Made = (
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Values,
  by: Mover,
) => Promise<Values>;

let made: Made | null = null;

export function onRepeatMade(next: Made): void {
  made = next;
}

/** Checks a repeat being made and returns the values the host fills on it. */
export async function repeatMade(...args: Parameters<Made>): Promise<Values> {
  if (!args[1].repeats) return {};
  if (!made) throw new Error("repeats: its operations are not loaded");
  return made(...args);
}
