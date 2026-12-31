// What a `needs` field may hold (stage 157, ADR 2170): records that are here and can be needed. The
// ids are another pack's, so the host checks them as they are written, and finds what names a
// record before it goes in the Trash (records/document-rules.ts).
import type { CoreDatabase } from "@composable-os/db";
import { type Needs, needsIn } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { type NeededRecord, neededRecords, needsOfRecords } from "./facts.ts";

/** Refuses a need for something that is not here, or a range that runs backwards or across groups. */
export async function assertNeeds(
  db: Kysely<CoreDatabase>,
  object: ObjectDefinition,
  values: Readonly<Record<string, unknown>>,
): Promise<void> {
  const field = object.needs?.field;
  const needs = field ? needsIn(values[field]) : null;
  if (field && needs) await assertNeedsHere(db, needs, field);
}

/** The same for `needs` kept anywhere else: a location's door. `field` is where a refusal points. */
export async function assertNeedsHere(
  db: Kysely<CoreDatabase>,
  needs: Needs,
  field: string,
): Promise<void> {
  const refuse = (at: number, message: string, extra: Record<string, unknown> = {}) =>
    new ValidationError(message, { reason: "needs", field, item: at, ...extra });
  const known = new Map<string, NeededRecord>();
  for (const of of new Set(needs.items.map((item) => item.of))) {
    const target = getObject(of);
    const ids = needs.items
      .filter((item) => item.of === of)
      .flatMap((item) => [item.id, ...(item.upTo ? [item.upTo] : [])]);
    const found = target?.needed ? await neededRecords(db, target, { by: "id", ids }) : [];
    for (const record of found) known.set(`${of}:${record.id}`, record);
  }
  const seen = new Set<string>();
  for (const [at, item] of needs.items.entries()) {
    const from = known.get(`${item.of}:${item.id}`);
    if (!from) {
      throw refuse(at, "One of the things it needs is not here any more. Take it off, then save.", {
        id: item.id,
      });
    }
    if (seen.has(`${item.of}:${item.id}`)) throw refuse(at, `${from.title} is there twice.`);
    seen.add(`${item.of}:${item.id}`);
    if (!item.upTo) continue;
    const to = known.get(`${item.of}:${item.upTo}`);
    if (!to || from.order === null || to.order === null || to.group !== from.group) {
      throw refuse(at, "A highest level is one from the same list.", { id: item.upTo });
    }
    if (to.order < from.order) throw refuse(at, `${to.title} is below ${from.title}.`);
  }
}

/** Whether a stored `needs` names this record. */
export const needsName = (doc: unknown, object: string, id: string): boolean =>
  needsIn(doc)?.items.some((item) => item.of === object && (item.id === id || item.upTo === id)) ??
  false;

const isValues = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Whether a change to a record only says that something of `extensionId`'s own is needed for it, or
 * no longer is (ADR 2350): a grading day makes its event need the grading's invitation. Nothing else
 * may be written with it. What the record needs of anybody else stays as the business set it: the
 * items, who is asked for them (`under`, `since`), and whether all are asked or any one. An own item
 * is added only where all are asked. Such a change, made by a person's own tool, is that person's
 * act (pipeline.ts).
 */
export async function onlyOwnNeeds(
  db: Kysely<CoreDatabase>,
  extensionId: string,
  input: unknown,
): Promise<boolean> {
  if (!isValues(input) || typeof input.object !== "string" || typeof input.id !== "string") {
    return false;
  }
  const object = getObject(input.object);
  const field = object?.needs?.field;
  if (!object || !field || !isValues(input.values)) return false;
  const named = Object.keys(input.values);
  if (named.length !== 1 || named[0] !== field) return false;
  const found = (await needsOfRecords(db, object, [input.id])).get(input.id);
  if (!found) return false;
  const before = found.needs;
  const after = needsIn(input.values[field]);
  const others = (needs: Needs | null) =>
    (needs?.items ?? []).filter((item) => getObject(item.of)?.extension !== extensionId);
  const theirs = others(before);
  if (JSON.stringify(others(after)) !== JSON.stringify(theirs)) return false;
  if (!after) return true;
  // Who is asked is part of what the others need. With no others, an own item is asked of the same
  // people or of everybody.
  const asks = (key: "under" | "since") =>
    (after[key] ?? null) === (before?.[key] ?? null) || (!theirs.length && !after[key]);
  if (!asks("under") || !asks("since")) return false;
  // Whether all are asked or any one is the business's choice, once there is more than one.
  const several = (before?.items.length ?? 0) > 1 && after.items.length > 1;
  if (theirs.length && several && after.match !== before?.match) return false;
  if (after.match === "all") return true;
  // Beside "any of these" an own item is one more way in for everybody, so none is added there; one
  // taken off is a way in the less.
  const own = (needs: Needs | null) =>
    (needs?.items ?? []).filter((item) => getObject(item.of)?.extension === extensionId);
  const had = own(before).map((item) => JSON.stringify(item));
  return before?.match === "any" && own(after).every((item) => had.includes(JSON.stringify(item)));
}
