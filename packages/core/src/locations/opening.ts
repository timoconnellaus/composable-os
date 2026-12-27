// Opening a location (stage 168, ADR 2284): its set-up copied from another one, and which plans and
// passes work there.
//
// Copied: its rooms (every object `located` with `copied`), its weekly hours, and what it has of
// its own (`core_location_value`). Never people, bookings, payments, classes or a day that
// differed. Everything else is the organisation's already and needs no copy.
//
// Which plans work there is never assumed. A plan that works at every location, or at chosen ones,
// is answered yes or no, and the answer is carried to what members already hold from it: with no,
// "every location" becomes the ones there were; with yes, a chosen list gains the new one.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, type RawBuilder, sql } from "kysely";
import { ValidationError } from "../errors.ts";
import { fieldStorage, objectTableOf } from "../extensions/schema.ts";
import { listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { searchDoc } from "../operations/record-values.ts";
import { viewColumnOf } from "../records/columns.ts";
import { rowUserId } from "../users.ts";
import { type AnyRow, buyableSource, visibleSource } from "../visibility/index.ts";

type Db = Kysely<CoreDatabase>;

/** The most rooms and the like one location is copied with. */
const COPIED_MAX = 200;

const PUBLIC = { kind: "public" } as const;

/** One plan or pass a new location is answered for. */
export interface WorksQuestion {
  object: string;
  id: string;
  title: string;
  /** It works everywhere now, or at the locations chosen. */
  now: "every" | "chosen";
  /** How many people hold something made from it. */
  holders: number;
}

interface Followed {
  object: ObjectDefinition;
  table: string;
  link: string;
  worksAt: string;
  locations: string;
  /** Only what is still somebody's: an ended membership is nobody's to answer for. */
  live: RawBuilder<unknown>;
}

const column = (object: ObjectDefinition, name: string): string => {
  const storage = fieldStorage(object.name, name);
  const found = storage?.own ? storage.column : undefined;
  if (!found) throw new Error(`worksAt: ${object.name}.${name} has no column of its own`);
  return found;
};

/** The objects answered for: they say where they work, and are not made from another that does. */
function questioned(): { object: ObjectDefinition; followers: Followed[] }[] {
  return listObjects()
    .filter((o) => o.worksAt && !o.worksAt.follows)
    .map((object) => ({
      object,
      followers: listObjects().flatMap((f): Followed[] => {
        const follows = f.worksAt?.follows;
        const table = objectTableOf(f.name);
        if (!f.worksAt || !follows || !table) return [];
        if (f.fields.find((x) => x.name === follows)?.options?.to !== object.name) return [];
        return [
          {
            object: f,
            table,
            link: column(f, follows),
            worksAt: column(f, f.worksAt.field),
            locations: column(f, f.worksAt.locations),
            live:
              f.states && f.allowance?.kind === "holder" && f.allowance.live
                ? sql`AND ${sql.ref(column(f, f.states.field))} IN (${sql.join([...f.allowance.live])})`
                : sql``,
          },
        ];
      }),
    }));
}

/** What anyone may buy of an object now: on sale. Nothing when it is never sold to the public. */
async function onSale(db: Db, object: ObjectDefinition): Promise<Set<string>> {
  let source: ReturnType<typeof buyableSource>;
  try {
    source = buyableSource({ principal: PUBLIC }, object);
  } catch {
    return new Set();
  }
  const rows = await db.selectFrom(source).select("id").execute();
  return new Set(rows.map((r) => String(r.id)));
}

/** The plans and passes a new location needs an answer for: on sale, or held by somebody. */
export async function worksQuestions(
  ctx: Pick<HandlerContext, "db" | "principal">,
): Promise<WorksQuestion[]> {
  const out: WorksQuestion[] = [];
  for (const { object, followers } of questioned()) {
    const works = object.fields.find((f) => f.name === object.worksAt?.field);
    const title = object.fields.find((f) => f.name === object.titleField);
    const worksColumn = works ? viewColumnOf(works) : null;
    const titleColumn = title ? viewColumnOf(title) : null;
    if (!worksColumn) continue;
    const rows = (await ctx.db
      .selectFrom(visibleSource(ctx, object))
      .selectAll()
      .orderBy("id")
      .execute()) as AnyRow[];
    const asked = rows.filter((r) => r[worksColumn] !== "home");
    if (!asked.length) continue;
    const sold = await onSale(ctx.db, object);
    const held = new Map<string, number>();
    for (const f of followers) {
      const counts = await sql<{ id: string; n: number }>`
        SELECT ${sql.ref(f.link)} AS id, count(*) AS n FROM ${sql.table(f.table)}
        WHERE deleted_at IS NULL AND ${sql.ref(f.link)} IS NOT NULL ${f.live} GROUP BY ${sql.ref(f.link)}
      `.execute(ctx.db);
      for (const c of counts.rows) held.set(c.id, (held.get(c.id) ?? 0) + Number(c.n));
    }
    for (const row of asked) {
      const id = String(row.id);
      const holders = held.get(id) ?? 0;
      if (!holders && !sold.has(id)) continue;
      out.push({
        object: object.name,
        id,
        title: String((titleColumn ? row[titleColumn] : null) ?? id),
        now: row[worksColumn] === "chosen" ? "chosen" : "every",
        holders,
      });
    }
  }
  return out;
}

/** One answer: whether a plan or a pass works at the new location. */
export interface WorksAnswer {
  object: string;
  id: string;
  works: boolean;
}

/** Refuses a location opened with a plan or a pass not answered for: nothing is assumed. */
export function assertAnswered(
  questions: readonly WorksQuestion[],
  answers: readonly WorksAnswer[],
): void {
  const missing = questions.filter(
    (q) => !answers.some((a) => a.object === q.object && a.id === q.id),
  );
  if (!missing.length) return;
  throw new ValidationError(
    `Say whether each of these works at the new location: ${missing
      .slice(0, 5)
      .map((q) => q.title)
      .join(", ")}${missing.length > 5 ? ` and ${missing.length - 5} more` : ""}`,
    {
      rule: "location_plans",
      field: "plans",
      plans: missing.map(({ object, id, title }) => ({ object, id, title })),
    },
  );
}

/**
 * Queues the answers. A plan keeps to where it worked (`before`, every location there was) or gains
 * the new one, and so does everything members hold from it. The plan has a history entry; what
 * follows it is counted there.
 */
export function queueAnswers(
  ctx: HandlerContext,
  location: string,
  before: readonly string[],
  questions: readonly WorksQuestion[],
  answers: readonly WorksAnswer[],
): void {
  const all = questioned();
  for (const question of questions) {
    const works = answers.find((a) => a.object === question.object && a.id === question.id)?.works;
    const entry = all.find((q) => q.object.name === question.object);
    const table = objectTableOf(question.object);
    if (works === undefined || !entry?.object.worksAt || !table) continue;
    const { object, followers } = entry;
    const targets = [
      {
        table,
        where: sql`id = ${question.id}`,
        worksAt: column(object, object.worksAt?.field as string),
        locations: column(object, object.worksAt?.locations as string),
      },
      ...followers.map((f) => ({
        table: f.table,
        where: sql`${sql.ref(f.link)} = ${question.id}`,
        worksAt: f.worksAt,
        locations: f.locations,
      })),
    ];
    for (const t of targets) {
      const works_ = sql.ref(t.worksAt);
      const list = sql.ref(t.locations);
      ctx.write(
        (works
          ? sql`UPDATE ${sql.table(t.table)} SET ${list} = coalesce(${list}, '[]') || jsonb_build_array(CAST(${location} AS text)), updated_at = ${ctx.now}
              WHERE ${t.where} AND ${works_} = 'chosen' AND NOT coalesce(${list}, '[]') @> jsonb_build_array(CAST(${location} AS text))`
          : sql`UPDATE ${sql.table(t.table)} SET ${works_} = 'chosen', ${list} = CAST(${JSON.stringify(before)} AS jsonb), updated_at = ${ctx.now}
              WHERE ${t.where} AND coalesce(${works_}, 'every') = 'every'`
        ).compile(ctx.db),
      );
    }
    ctx.recordChange({
      object: object.name,
      id: question.id,
      action: "update",
      before: { worksAt: question.now },
      after: { newLocation: location, works, heldBy: question.holders },
    });
  }
}

/** Queues what a location takes from another: its rooms, its week and its own values. */
export async function queueCopy(
  ctx: HandlerContext,
  from: { id: string; timezone: string },
  to: { id: string; timezone: string },
): Promise<{ object: string; count: number }[]> {
  const by = rowUserId(ctx.user);
  const copied: { object: string; count: number }[] = [];
  for (const object of listObjects()) {
    const table = objectTableOf(object.name);
    if (!object.located?.copied || !table) continue;
    const at = column(object, object.located.field);
    const own = object.fields.flatMap((f) => {
      const storage = fieldStorage(object.name, f.name);
      return storage?.own && storage.column ? [{ column: storage.column, type: f.fieldType }] : [];
    });
    const names = own.map((f) => f.column).filter((c) => c !== at);
    const { rows } = await sql<{ id: string; title: string | null }>`
      SELECT id, ${object.titleField ? sql.ref(column(object, object.titleField)) : sql`NULL`} AS title
      FROM ${sql.table(table)} WHERE deleted_at IS NULL AND ${sql.ref(at)} = ${from.id}
      ORDER BY id LIMIT ${COPIED_MAX}
    `.execute(ctx.db);
    const zones = new Set(own.filter((f) => f.type === "timezone").map((f) => f.column));
    for (const row of rows) {
      const id = newId("record");
      const values = names.map((c) =>
        zones.has(c)
          ? sql`CASE WHEN ${sql.ref(c)} = ${from.timezone} THEN ${to.timezone} ELSE ${sql.ref(c)} END`
          : sql.ref(c),
      );
      ctx.write(
        sql`INSERT INTO ${sql.table(table)} (id, created_at, updated_at, created_by, ${sql.join([at, ...names].map((c) => sql.ref(c)))})
          SELECT ${id}, ${ctx.now}, ${ctx.now}, ${ctx.user.id}, ${sql.join([sql`${to.id}`, ...values])}
          FROM ${sql.table(table)} WHERE id = ${row.id}`.compile(ctx.db),
        sql`INSERT INTO core_own_hours (object_type, record_id, hours, updated_at, updated_by)
          SELECT object_type, ${id}, hours, ${ctx.now}, ${by} FROM core_own_hours
          WHERE object_type = ${object.name} AND record_id = ${row.id}`.compile(ctx.db),
        ...searchDoc(object.name, id, row.title),
      );
      ctx.recordChange({
        object: object.name,
        id,
        action: "create",
        after: { copiedFrom: row.id, [object.located.field]: to.id },
      });
    }
    if (rows.length) copied.push({ object: object.name, count: rows.length });
  }
  ctx.write(
    sql`INSERT INTO core_location_hours (location_id, open, staffed, region, updated_at, updated_by)
      SELECT ${to.id}, open, staffed, region, ${ctx.now}, ${by} FROM core_location_hours
      WHERE location_id = ${from.id}`.compile(ctx.db),
    sql`INSERT INTO core_location_value (location_id, owner, record_id, field, value, set_at, set_by)
      SELECT ${to.id}, owner, record_id, field, value, ${ctx.now}, ${by} FROM core_location_value
      WHERE location_id = ${from.id}`.compile(ctx.db),
  );
  return copied;
}
