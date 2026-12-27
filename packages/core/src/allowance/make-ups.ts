// Make-ups (stage 182, ADR 2422): what someone gets for saying in time that they can't come. The
// spender declares it (the SDK's MakeUpSpec); this answers whether a record's Person gets one, and
// makes it in the batch of their own cancel.
//
// A make-up stands in place of the use that paid, never beside it: the use stays spent, so nobody
// has the class back and a make-up as well. Where the class going back would last longer than the
// make-up (a pass good for months), it goes back as it always did. Nothing is given for something
// that cost no use: an unlimited plan, one paid for at the desk.
//
// The most a business allows is held by the write: the cancel locks its Person's row and counts
// their others as they are once it has it, so two cancels at once never give one too many.
import { sql } from "kysely";
import { NotFoundError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { asHostChange, type HandlerContext, type RecordRef } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { pathReader } from "../records/windows.ts";
import { addLocalDays, localDateStart, localDay, localParts } from "../time/local.ts";
import {
  apartOf,
  type Candidate,
  holderOf,
  holdersOf,
  lapseOf,
  type OpenUse,
  openUse,
  placesFor,
  readSpender,
  readValues,
  spenderOf,
  type Values,
} from "./records.ts";
import { lastMoment } from "./starts.ts";

/** Why none is given. `back`: the class goes back to what paid, which lasts longer. */
export type NoMakeUp = "off" | "too_late" | "most" | "back" | "nothing";

export type MakeUpAnswer =
  | { gives: true; until: string | null; kinds: string[]; within: number | null }
  | { gives: false; why: NoMakeUp; notice?: number; most?: number; over?: string };

type Spec = NonNullable<NonNullable<ReturnType<typeof spenderOf>>["makeUp"]>;

const none = (why: NoMakeUp, more: { notice?: number; most?: number; over?: string } = {}) =>
  ({ gives: false, why, ...more }) as const;
const count = (value: unknown): number | null => {
  const n = value === null || value === undefined || value === "" ? Number.NaN : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const listOf = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

/** The term a local date falls in: its first day and its last, both included. */
async function termOf(ctx: HandlerContext, spec: Spec, date: string) {
  const object = spec.terms ? getObject(spec.terms.object) : undefined;
  if (!object || !spec.terms) return null;
  const column = (name: string) => {
    const field = object.fields.find((f) => f.name === name);
    return field ? viewColumnOf(field) : null;
  };
  const [from, until] = [column(spec.terms.from), column(spec.terms.until)];
  if (!from || !until) return null;
  const { rows } = await sql<{ id: string }>`SELECT id FROM ${sql.raw(object.source)}
    WHERE ${sql.raw(from)} <= CAST(${date} AS date) AND ${sql.raw(until)} >= CAST(${date} AS date)
    ORDER BY ${sql.raw(until)}, id LIMIT 1`.execute(ctx.db);
  const values = rows[0] ? await readValues(ctx, object, rows[0].id) : undefined;
  if (!values) return null;
  return { from: String(values[spec.terms.from]), until: String(values[spec.terms.until]) };
}

/** The last moment of a local date. */
const endOf = (date: string, zone: string): string => {
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  return lastMoment(localDateStart(addLocalDays({ year, month, day }, 1), zone));
};

/** When a make-up for something at `at` is over; null: never. */
async function overAt(
  ctx: HandlerContext,
  spec: Spec,
  useBy: { by: unknown; days: number | null },
  at: string,
  zone: string,
): Promise<string | null> {
  if (useBy.by === "never") return null;
  if (useBy.by === "days") return lastMoment(localDay(at, zone, (useBy.days ?? 30) + 1).from);
  const local = localParts(at, zone);
  // Between terms, or with none set, the end of next month: never less than they were told of.
  const term = useBy.by === "term" ? await termOf(ctx, spec, local.date) : null;
  if (term) return endOf(term.until, zone);
  const start = { year: local.year, month: local.month + 2, day: 1 };
  return lastMoment(localDateStart(start, zone));
}

/** From when the Person's make-ups count towards the most; null: those they hold and can use. */
async function countedFrom(ctx: HandlerContext, spec: Spec, over: unknown, zone: string) {
  if (over !== "month" && over !== "term") return null;
  const today = localParts(ctx.now, zone);
  const term = over === "term" ? await termOf(ctx, spec, today.date) : null;
  const [year, month, day] = (term?.from ?? `${today.year}-${today.month}-1`)
    .split("-")
    .map(Number) as [number, number, number];
  return new Date(localDateStart({ year, month, day }, zone)).toISOString();
}

/**
 * The Person's make-ups that count towards the most, as SQL for a read and for the guard: those a
 * cancel gave. One a person on the staff gave by hand has no source, and takes nobody's place.
 */
function counted(
  ctx: HandlerContext,
  spec: Spec,
  held: ObjectDefinition,
  person: string,
  from: string | null,
) {
  const table = objectTableOf(held.name);
  const field = held.fields.find((f) => f.name === spec.source);
  const source = field ? viewColumnOf(field) : null;
  if (!table || !source) throw new Error(`make-ups: ${held.name} has no table or no source`);
  const theirs = sql`FROM core_allowance a JOIN ${sql.raw(table)} t ON t.id = a.record_id
    LEFT JOIN core_allowance_period p ON p.object_type = a.object_type
      AND p.record_id = a.record_id AND p.period = 'total'
    WHERE a.object_type = ${held.name} AND a.person_id = ${person} AND a.live AND NOT a.trashed
      AND EXISTS (SELECT 1 FROM ${sql.raw(held.source)} s
        WHERE s.id = a.record_id AND s.${sql.raw(source)} IS NOT NULL)`;
  return from === null
    ? sql`${theirs} AND (a.valid_until IS NULL OR a.valid_until > ${ctx.now})
        AND coalesce(p.used, 0) < a.uses`
    : sql`${theirs} AND t.created_at >= CAST(${from} AS timestamptz)`;
}

/** A make-up already given for this record, and still the Person's: used or not. */
export async function makeUpOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<{ id: string; until: string | null } | null> {
  const spec = spenderOf(object)?.makeUp;
  const held = spec ? getObject(spec.object) : undefined;
  const source = held?.fields.find((f) => f.name === spec?.source);
  const column = source ? viewColumnOf(source) : null;
  if (!held || !column) return null;
  const { rows } = await sql<{ id: string; valid_until: string | null }>`
    SELECT s.id, a.valid_until FROM ${sql.raw(held.source)} s
    JOIN core_allowance a ON a.object_type = ${held.name} AND a.record_id = s.id
    WHERE s.${sql.raw(column)} = ${id} AND a.live AND NOT a.trashed LIMIT 1`.execute(ctx.db);
  const row = rows[0];
  return row
    ? { id: row.id, until: row.valid_until ? new Date(row.valid_until).toISOString() : null }
    : null;
}

interface Judged {
  answer: MakeUpAnswer;
  from: string | null;
  most: number | null;
}

/** Whether cancelling `values` now gives a make-up; `returning`: the class would go back too. */
async function judge(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Values,
  open: OpenUse,
  returning: boolean,
): Promise<Judged> {
  const def = spenderOf(object);
  const spec = def?.makeUp;
  const said = (answer: MakeUpAnswer): Judged => ({ answer, from: null, most: null });
  if (!def || !spec) return said(none("off"));
  const reader = pathReader(ctx, object, values);
  const setting = (name: string) => reader.setting(name);
  const { at } = await readSpender(ctx, object, def, values, { needAt: false });
  const notice = count(await setting(spec.notice)) ?? 0;
  const inTime = Date.parse(at) - Date.parse(ctx.now) >= notice * 60_000;
  // Paid by a make-up: said in time it is theirs again, never a second one, and too late it is used
  // (point 8). Its own notice decides, whatever the state does for a pass, and with make-ups off too.
  if (open.object === spec.object) return said(none(inTime ? "back" : "too_late", { notice }));
  const on = await setting(spec.on.setting);
  const kind = await reader.read(spec.kind);
  if ((on !== "all" && on !== "chosen") || typeof kind !== "string" || !kind) {
    return said(none("off"));
  }
  if (on === "chosen" && (await reader.read(`${spec.kind}.${spec.on.field}`)) !== true) {
    return said(none("off"));
  }
  const person = String(values[def.person] ?? "");
  const paid: Candidate | undefined = (await holdersOf(ctx, object, person)).find(
    (c) => c.id === open.record,
  );
  if (!paid) return said(none("nothing"));
  const allowed = spec.held ? paid.def.windows?.[spec.held] : undefined;
  if (allowed && (await pathReader(ctx, paid.object, paid.values).read(allowed)) === false) {
    return said(none("off"));
  }
  const apart = apartOf(paid, object, values, await placesFor(ctx, person, [paid]));
  if ((apart ? apart.uses : paid.terms.uses) === null) return said(none("nothing"));
  if (!inTime) return said(none("too_late", { notice }));
  const { zone } = paid.terms;
  const until = await overAt(
    ctx,
    spec,
    { by: await setting(spec.useBy.setting), days: count(await setting(spec.useBy.days)) },
    at,
    zone,
  );
  if (returning && until !== null && lapseOf(paid, at, apart) >= until) return said(none("back"));
  const held = getObject(spec.object);
  if (!held) return said(none("off"));
  const most = count(await setting(spec.most.setting));
  const over = await setting(spec.most.over);
  const from = await countedFrom(ctx, spec, over, zone);
  if (most !== null) {
    const { rows } = await sql<{
      n: string;
    }>`SELECT count(*) AS n ${counted(ctx, spec, held, person, from)}`.execute(ctx.db);
    if (Number(rows[0]?.n ?? 0) >= most) {
      return said(none("most", { most, over: typeof over === "string" ? over : "at_once" }));
    }
  }
  const also = spec.also ? listOf(await reader.read(`${spec.kind}.${spec.also}`)) : [];
  const within = spec.within ? count(await setting(spec.within.setting)) : null;
  return {
    answer: { gives: true, until, kinds: [...new Set([kind, ...also])], within: within || null },
    from,
    most,
  };
}

/**
 * What became of the make-up that paid for a record its person has cancelled: theirs again, or
 * used. Null when something else paid.
 */
export async function makeUpSpent(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<{ back: boolean; until: string | null } | null> {
  const spec = spenderOf(object)?.makeUp;
  if (!spec) return null;
  const row = await ctx.db
    .selectFrom("core_allowance_use as u")
    .innerJoin("core_allowance as a", (join) =>
      join.onRef("a.object_type", "=", "u.object_type").onRef("a.record_id", "=", "u.record_id"),
    )
    .select(["u.object_type", "u.returned_at", "a.valid_until"])
    .where("u.spender_type", "=", object.name)
    .where("u.spender_id", "=", id)
    .orderBy("u.spent_at", "desc")
    .orderBy("u.id", "desc")
    .executeTakeFirst();
  if (row?.object_type !== spec.object) return null;
  return {
    back: row.returned_at !== null,
    until: row.valid_until ? new Date(row.valid_until).toISOString() : null,
  };
}

/** What cancelling a record now would give, as a preview; null when it holds no use to make up. */
export async function makeUpAnswer(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  to: string,
): Promise<MakeUpAnswer | null> {
  const def = spenderOf(object);
  const values = await readValues(ctx, object, id);
  if (!values) throw new NotFoundError(object.name, id);
  const open = await openUse(ctx, { object: object.name, id });
  if (!def?.makeUp || !open || !def.makeUp.in.includes(to)) return null;
  return (await judge(ctx, object, values, open, def.returnIn.includes(to))).answer;
}

/**
 * Settles a spender's move out of the state it spent in: makes the make-up it earns, and answers
 * whether its use goes back.
 */
export async function settleMakeUp(
  ctx: HandlerContext,
  object: ObjectDefinition,
  ref: RecordRef,
  values: Values,
  move: { open: OpenUse; to: string; returning: boolean },
): Promise<boolean> {
  const def = spenderOf(object);
  const spec = def?.makeUp;
  if (!def || !spec) return move.returning;
  // One was given for it before: whatever happens to the record now, the class is not back as well.
  if (move.returning && (await makeUpOf(ctx, object, ref.id))) return false;
  if (!spec.in.includes(move.to)) return move.returning;
  const { answer, from, most } = await judge(ctx, object, values, move.open, move.returning);
  if (!answer.gives) {
    return move.open.object === spec.object ? answer.why === "back" : move.returning;
  }
  const held = getObject(spec.object) as ObjectDefinition;
  const holds = holderOf(held);
  if (!holds?.until) return move.returning;
  const person = String(values[def.person]);
  if (most !== null && !ctx.simulation) {
    ctx.write(
      sql`SELECT 1 FROM core_person WHERE id = ${person} FOR UPDATE`.compile(ctx.db),
      sql`INSERT INTO core_limit_guard (object_type, record_id, rule, most, others)
        SELECT ${held.name}, ${ref.id}, 'at_once', CAST(${most} AS bigint), count(*)
        ${counted(ctx, spec, held, person, from)}`.compile(ctx.db),
    );
  }
  const { createRecord } = await import("../operations/record-create.ts");
  await createRecord(
    asHostChange(ctx, { object: held.name, makes: true }),
    held,
    {
      [holds.person]: person,
      [holds.uses]: 1,
      [holds.until]: answer.until,
      [spec.source]: ref.id,
      [spec.kinds]: answer.kinds,
      ...(spec.within ? { [spec.within.field]: answer.within } : {}),
    },
    { by: "host", checkReferences: false },
  );
  return false;
}
