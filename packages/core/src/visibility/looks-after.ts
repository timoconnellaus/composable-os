// Who on the staff looks after a Person (`team`, ADR 0831), as a subquery: a live record of a
// declaring object names the account in one of its staff fields. A pack role's reach
// (pack-role-looks-after.ts, ADR 0889) and private records (private.ts, ADR 2030) both ask here.
import { type RawBuilder, sql } from "kysely";
import { getObject } from "../fields/index.ts";
import { viewColumnOf } from "../records/columns.ts";

/** One object whose records say who looks after whom (`team`, ADR 0831), as the role's pack has it. */
export interface LooksAfterTeam {
  /** `<extension>.<object>`. */
  readonly object: string;
  /** Its relation to the Person. */
  readonly person: string;
  /** Its user fields naming who looks after them. */
  readonly staff: readonly string[];
  /** Its states field and the states in which it counts; absent: every record counts. */
  readonly live?: { readonly field: string; readonly states: readonly string[] };
}

/** The view column of a field, by names, or null. */
export const columnOf = (objectName: string, fieldName: string): string | null => {
  const field = getObject(objectName)?.fields.find((f) => f.name === fieldName);
  return field ? viewColumnOf(field) : null;
};

/**
 * The People `limit.userId` looks after, as a subquery of person ids, or null when no team can be
 * read (fail closed: nobody). One SELECT per team, joined by UNION; the account is a bound value
 * in each, and a live state list is at most twenty more.
 */
export function looksAfterPeople(limit: {
  readonly userId: string;
  readonly teams: readonly LooksAfterTeam[];
}): RawBuilder<unknown> | null {
  const parts: RawBuilder<unknown>[] = [];
  for (const [i, team] of limit.teams.entries()) {
    const t = `la${i}`;
    const object = getObject(team.object);
    const person = columnOf(team.object, team.person);
    const staff = team.staff.map((f) => columnOf(team.object, f));
    const state = team.live ? columnOf(team.object, team.live.field) : null;
    if (!object || !person || staff.some((c) => !c) || (team.live && !state)) return null;
    const named = sql.join(
      (staff as string[]).map((c) => sql`${sql.ref(`${t}.${c}`)} = ${limit.userId}`),
      sql` OR `,
    );
    const live =
      team.live && state
        ? sql` AND ${sql.ref(`${t}.${state}`)} IN (${sql.join(team.live.states.map((s) => sql`${s}`))})`
        : sql``;
    parts.push(
      sql`SELECT ${sql.ref(`${t}.${person}`)} FROM ${sql.table(object.source)} AS ${sql.raw(t)} WHERE ${sql.ref(`${t}.${person}`)} IS NOT NULL AND (${named})${live}`,
    );
  }
  if (!parts.length) return null;
  return sql.join(parts, sql` UNION `);
}
