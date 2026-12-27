// Records only their customer and the staff who look after that customer now read (ADR 2030): a
// workout a member recorded themselves, an exercise of their own. An object declares them:
//   customer: { field: "person", …, private: { field: "source", in: ["own"] } }
//
// Such a record is left out of the object's `rec_*` view altogether, so everything that reads
// the view (query.sql, dashboards, exports, summaries, embeddings, automations, the packs'
// counts) leaves it out without knowing the rule. It is in the object's second view, `own_x_*`
// (extensions/schema.ts), which only this folder reads, for:
//   - its customer: their own rows, never what is shared with every member;
//   - a staff account that looks after them now: a live record of the same extension that declares
//     a `team` names the account (ADR 0831). Read at every call, so it ends with the coaching. An
//     admin has no other way in, and only a person reads them: no assistant, MCP client or
//     automation, whoever it works for;
//   - the host while it writes for that customer (`orgReaderFor`), and for nobody else's rows.
// Where an object says who a record was sent to (`carers.named`, ADR 2360), only the account it
// names. `orgReader` reads none of them. Their customer changes one, and where the object declares
// `teamWrites` (ADR 2320) a person who looks after that customer now (`assertPrivateWriter`), or
// where it declares `carers.write` (ADR 2360) one who reads it, in those fields alone
// (`writesAsCarer`); what the pipeline does with the change is in pipeline/private-changes.ts.
import { type RawBuilder, sql } from "kysely";
import { ForbiddenError } from "../errors.ts";
import { fieldStorage, privateViewOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import type { Principal } from "../principals.ts";
import { viewColumnOf } from "../records/columns.ts";
import { type LooksAfterTeam, looksAfterPeople } from "./looks-after.ts";

/** Whether the object keeps any of its records private. */
export function keepsPrivate(object: ObjectDefinition): boolean {
  return object.customer?.private !== undefined;
}

/** Whether a record of `object` holding `values` is private (values by field name). */
export function isPrivateRecord(
  object: ObjectDefinition | undefined,
  values: Readonly<Record<string, unknown>> | null | undefined,
): boolean {
  const kept = object?.customer?.private;
  if (kept === undefined || !values) return false;
  return kept === true || kept === "alone" || kept.in.includes(String(values[kept.field] ?? ""));
}

/** Whether a customer may remove one of their own records of `object` (`customer.delete`). */
export function customerMayDelete(
  object: ObjectDefinition,
  values: Readonly<Record<string, unknown>> | null | undefined,
): boolean {
  const may = object.customer?.delete;
  return may === true || (may === "private" && isPrivateRecord(object, values));
}

/** The extension's teams, as the registry has them: who looks after whom. */
function teamsOf(object: ObjectDefinition): LooksAfterTeam[] {
  return listObjects().flatMap((o) =>
    o.team && o.extension !== undefined && o.extension === object.extension
      ? [
          {
            object: o.name,
            person: o.team.person,
            staff: o.team.staff,
            ...(o.team.live ? { live: o.team.live } : {}),
          },
        ]
      : [],
  );
}

/**
 * The private rows `principal` reads, as a predicate on the column holding whose they are, or
 * null for none. Staff callers only: a customer's own scope names them itself.
 */
function readerWhere(
  principal: Principal,
  object: ObjectDefinition,
  owner: RawBuilder<unknown>,
): RawBuilder<unknown> | null {
  if (principal.kind !== "staff") return null;
  if (principal.privateOf !== undefined) return sql`${owner} = ${principal.privateOf}`;
  // Its customer's alone (a workout they saved to do again): not their coach's either.
  if (object.customer?.private === "alone") return null;
  // Only a person, as with the notes kept from the whole staff (ADR 0832): not an assistant or an
  // MCP client working for the coach. A tool of the record's own pack reads for the person who
  // called it; another pack's, nothing.
  const account = readingPerson(principal, object);
  if (!account) return null;
  const people = looksAfterPeople({ userId: account, teams: teamsOf(object) });
  if (!people) return null;
  // Sent to somebody (ADR 2360): theirs to read only while they are named on it too.
  const { named } = object.customer?.carers ?? {};
  if (!named) return sql`${owner} IN (${people})`;
  const columns = named.map((name) => {
    const field = object.fields.find((f) => f.name === name);
    return field ? viewColumnOf(field) : null;
  });
  // A field that is not there names nobody (fail closed).
  if (columns.some((column) => !column)) return null;
  const isNamed = sql.join(
    (columns as string[]).map((column) => sql`${sql.ref(`pr.${column}`)} = ${account}`),
    sql` OR `,
  );
  return sql`(${owner} IN (${people}) AND (${isNamed}))`;
}

const ownerColumnOf = (object: ObjectDefinition): string | null => {
  const field = object.fields.find((f) => f.name === object.customer?.field);
  return field ? viewColumnOf(field) : null;
};

/**
 * The rows of an object that keeps some private, as a staff caller reads them: every other row,
 * and the private ones of the People they look after now. Null: the plain view is right.
 */
export function privateStaffRows(
  principal: Principal,
  given: ObjectDefinition,
): RawBuilder<unknown> | null {
  const object = getObject(given.name) ?? given;
  if (!keepsPrivate(object)) return null;
  const owner = ownerColumnOf(object);
  const where = owner ? readerWhere(principal, object, sql.ref(`pr.${owner}`)) : null;
  if (!where) return null;
  return sql`SELECT * FROM ${sql.table(object.source)} UNION ALL SELECT * FROM ${sql.table(privateViewOf(object.name))} AS pr WHERE ${where}`;
}

/**
 * Every live row of an object, private ones included, as the text after FROM: for the host's own
 * statement about one record it is already writing (its open history row), and for counting how
 * many a person has done (tally.ts, ADR 2440), which tells nobody else what they are.
 */
export function everyLiveRow(object: ObjectDefinition, alias = "every"): string {
  return keepsPrivate(object)
    ? `(SELECT * FROM ${object.source} UNION ALL SELECT * FROM ${privateViewOf(object.name)}) AS ${alias}`
    : `${object.source} AS ${alias}`;
}

/**
 * The same over the object's table, with its Trash: the predicate its rows meet, aliased `alias`,
 * or null when the object keeps none private. No staff account reads a private record in the
 * Trash, one who looks after its customer included, so none restores it.
 */
export function privateTableWhere(
  principal: Principal,
  object: ObjectDefinition,
  alias: string,
): RawBuilder<unknown> | null {
  const kept = object.customer?.private;
  if (kept === undefined || !object.customer) return null;
  const column = (name: string) => fieldStorage(object.name, name)?.column;
  const owner = column(object.customer.field);
  const mine = principal.kind === "staff" ? principal.privateOf : undefined;
  const readable =
    owner && mine !== undefined ? sql`${sql.ref(`${alias}.${owner}`)} = ${mine}` : sql`false`;
  if (kept === true || kept === "alone") return sql`(${readable})`;
  const by = column(kept.field);
  // A column that is not there says nothing of the row: nothing is read (fail closed).
  if (!by) return sql`false`;
  const isPrivate = sql`coalesce(${sql.ref(`${alias}.${by}`)}, '') IN (${sql.join(kept.in.map((v) => sql`${v}`))})`;
  return sql`(NOT ${isPrivate} OR ${readable})`;
}

/** The person on the staff who reads the object's private records in this call, or null. */
function readingPerson(principal: Principal, object: ObjectDefinition): string | null {
  if (principal.kind !== "staff" || !principal.person) return null;
  const { account, extension } = principal.person;
  return extension && extension !== object.extension ? null : account;
}

/** Whether the person making this call looks after `owner` now. */
export async function looksAfterOwner(
  ctx: Pick<HandlerContext, "principal" | "db">,
  object: ObjectDefinition,
  owner: unknown,
): Promise<boolean> {
  const account = readingPerson(ctx.principal, object);
  const people = account ? looksAfterPeople({ userId: account, teams: teamsOf(object) }) : null;
  if (!people || typeof owner !== "string" || !owner) return false;
  const { rows } = await sql`SELECT 1 AS found WHERE ${owner} IN (${people})`.execute(ctx.db);
  return rows.length > 0;
}

/**
 * Whether a staff caller who reads this private record may change these of its fields (ADR 2360):
 * a coach answering an update sent to them. The caller has read it through the seam, which says
 * they look after its customer and, where it is declared, that it was sent to them.
 */
export function writesAsCarer(
  ctx: Pick<HandlerContext, "principal">,
  object: ObjectDefinition,
  fields: readonly string[],
): boolean {
  const { principal } = ctx;
  const may = object.customer?.carers?.write;
  if (principal.kind !== "staff" || !principal.person || principal.privateOf !== undefined) {
    return false;
  }
  return may !== undefined && fields.length > 0 && fields.every((name) => may.includes(name));
}

/**
 * Refuses a staff caller's write of a private record: it is its customer's, and a coach who
 * reads it does not change it, unless the object lets who looks after them (`teamWrites`), or lets
 * them answer in some fields (`writesAsCarer`). The host writing for that customer passes.
 */
export async function assertPrivateWriter(
  ctx: Pick<HandlerContext, "principal" | "db">,
  object: ObjectDefinition,
  ...states: (Readonly<Record<string, unknown>> | null | undefined)[]
): Promise<void> {
  if (!states.some((values) => isPrivateRecord(object, values))) return;
  const { principal } = ctx;
  const owner = object.customer?.field;
  if (
    principal.kind === "staff" &&
    principal.privateOf !== undefined &&
    owner !== undefined &&
    states.every((values) => !values || values[owner] === principal.privateOf)
  ) {
    return;
  }
  // One record stays one person's, and stays private, whoever writes it.
  const held = states.filter((values) => values);
  if (
    object.customer?.teamWrites &&
    owner !== undefined &&
    held.every((values) => isPrivateRecord(object, values)) &&
    new Set(held.map((values) => values?.[owner])).size === 1 &&
    (await looksAfterOwner(ctx, object, held[0]?.[owner]))
  ) {
    return;
  }
  throw new ForbiddenError(
    `This ${object.label.toLowerCase()} is their own: only they can add or change it`,
    { rule: "private_record", object: object.name },
  );
}
