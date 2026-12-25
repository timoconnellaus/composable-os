// What a record moved to another time keeps (`allowance.spends.movedFrom`, ADR 2120 as amended): a
// move is the same booking at another time, so it stays as long, and uses as much, as when it was
// booked, whatever its kind or its chosen length says now, and though that length is gone.
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { readValues, spenderOf } from "./records.ts";

const named = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/**
 * The values of the record that `after` (one being made) is moved from, when it keeps that one's
 * length and uses: the same person's, for the same kind and the same chosen length, or with none
 * named because that length is gone. Null for anything else: it is judged as a new one.
 */
export async function keptByMove(
  ctx: HandlerContext,
  object: ObjectDefinition,
  after: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const def = spenderOf(object);
  const from = def?.movedFrom ? named(after[def.movedFrom.field]) : null;
  if (!def || !from) return null;
  const source = await readValues(ctx, object, from);
  const person = named(after[def.person]);
  if (!source || !person || source[def.person] !== person) return null;
  const relations = new Set(
    [
      object.staffed?.kind,
      object.staffed?.open?.length.choice?.by,
      ...(def.units?.from.map((path) => path.split(".")[0]) ?? []),
    ].filter((name): name is string => !!name),
  );
  for (const relation of relations) {
    const was = named(source[relation]);
    const now = named(after[relation]);
    if (was === now) continue;
    if (!was || now) return null;
    const to = object.fields.find((f) => f.name === relation)?.options?.to;
    const target = to ? getObject(to) : undefined;
    if (!target || (await readValues(ctx, target, was))) return null;
  }
  return source;
}
