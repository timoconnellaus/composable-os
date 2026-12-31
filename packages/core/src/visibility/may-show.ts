// Whether one person may be shown to another at all (ADR 2160), for every place that shows people:
// beside what they wrote and who is going (shown.ts), and a challenge's board (tally.ts). Each is a
// piece of SQL, so it is asked in the same read as whatever it is asked for.
import type { CircleShown } from "@composable-os/sdk";
import { type RawBuilder, sql } from "kysely";
import { listObjects } from "../fields/index.ts";
import { type Circle, circleOf, col, ownerOf, table } from "./circle.ts";
import type { Reader } from "./index.ts";

/** The profile picture's file of the Person in `who`, null for none. */
export const pictureOf = (who: RawBuilder<unknown>) =>
  sql<
    string | null
  >`(SELECT f.id FROM core_member_file f WHERE f.use = 'profile' AND f.person_id = ${who})`;

/** A Person who may be shown: there, and no child (`isMinor`, as SQL). */
export const grown = (person: RawBuilder<unknown>) =>
  sql`${person}.deleted_at IS NULL AND NOT core_person_child(${person}.id, now()) AND NOT EXISTS (SELECT 1 FROM core_agreement_minor m WHERE m.person_id = ${person}.id)`;

/** Neither blocked the other, in this circle. */
export function apart(circle: Circle, me: string, who: RawBuilder<unknown>): RawBuilder<unknown> {
  const { block } = circle;
  if (!block) return sql`false`;
  const by = ownerOf(block.object);
  const blocked = col(block.object, block.part.who);
  return sql`EXISTS (SELECT 1 FROM ${table(block.object)} WHERE (${by} = ${me} AND ${blocked} = ${who}) OR (${blocked} = ${me} AND ${by} = ${who}))`;
}

export const customerOf = (reader: Reader): string | null =>
  reader.principal.kind === "customer" ? reader.principal.personId : null;

/** The circle where people say where they may be shown, and the field that says so for `where`. */
export function listing(where: CircleShown): { circle: Circle; field: string } | null {
  for (const object of listObjects()) {
    if (object.circle?.role !== "pause") continue;
    const field = object.circle.shows?.[where];
    const circle = field ? circleOf(object) : null;
    if (circle && field) return { circle, field };
  }
  return null;
}

/** Those among `who` who said yes. */
export function saidYes(l: { circle: Circle; field: string }, who: RawBuilder<unknown>) {
  const { pause } = l.circle;
  if (!pause) return sql`false`;
  return sql`EXISTS (SELECT 1 FROM ${table(pause.object)} WHERE ${ownerOf(pause.object)} = ${who} AND ${col(pause.object, l.field)})`;
}
