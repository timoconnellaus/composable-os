// Milestones (stage 189, ADR 2492): a number of visits, or years as a member. No count is kept: the
// visit that is somebody's 100th is found by its date.
import type { CoreDatabase } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { planSources } from "../door/settings.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { jsonList } from "../records/common.ts";
import { loadGeneralSettings } from "../settings.ts";
import { shortName } from "../visibility/circle.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { grown, listing, saidYes } from "../visibility/may-show.ts";
import { addReward } from "./give.ts";
import { columnsOf } from "./joined.ts";
import { tellPerson } from "./mail.ts";
import type { StoredRewards } from "./settings.ts";

type Db = Kysely<CoreDatabase>;
const HOUR = 3_600_000;
/** A visit taken back in this time gives nothing. */
const SETTLES_MS = 15 * 60_000;
/** One older than this is history that was brought in. */
const RECENT_MS = 48 * HOUR;
const before = (now: string, ms: number) => new Date(Date.parse(now) - ms).toISOString();

export interface Reached {
  personId: string;
  unit: "visits" | "years";
  reached: number;
  at: string;
}

const sinceOf = (settings: StoredRewards, now: string) => {
  const recent = before(now, RECENT_MS);
  const since = settings.milestonesSince;
  return since && since > recent ? since : recent;
};

/** Who reached a number of visits, and was not given it yet. */
export async function visitsReached(
  db: Db,
  settings: StoredRewards,
  now: string,
): Promise<Reached[]> {
  const at = settings.milestones.filter((m) => m.unit === "visits").map((m) => m.at);
  if (!settings.milestonesOn || !at.length) return [];
  const since = sinceOf(settings, now);
  const { rows } = await sql<{ person_id: string; n: string; at: string }>`
    SELECT v.person_id, v.n, v.at FROM (
      SELECT person_id, at, created_at,
        row_number() OVER (PARTITION BY person_id ORDER BY at, id) AS n
      FROM core_visit WHERE person_id IN
        (SELECT person_id FROM core_visit WHERE at > CAST(${since} AS timestamptz))) v
    JOIN core_person p ON p.id = v.person_id AND p.deleted_at IS NULL
    WHERE v.n IN (${sql.join(at)}) AND v.at > CAST(${since} AS timestamptz)
      AND v.created_at <= CAST(${before(now, SETTLES_MS)} AS timestamptz)
      AND NOT EXISTS (SELECT 1 FROM core_milestone m
        WHERE m.person_id = v.person_id AND m.unit = 'visits' AND m.reached = v.n)
    ORDER BY v.at LIMIT 100`.execute(db);
  return rows.map((row) => ({
    personId: row.person_id,
    unit: "visits",
    reached: Number(row.n),
    at: row.at,
  }));
}

/** Who has been a member for so many years, to the day. */
export async function yearsReached(
  db: Db,
  settings: StoredRewards,
  now: string,
): Promise<Reached[]> {
  const years = settings.milestones.filter((m) => m.unit === "years").map((m) => m.at);
  if (!settings.milestonesOn || !years.length) return [];
  const since = sinceOf(settings, now);
  const { timezone } = await loadGeneralSettings(db);
  const out: Reached[] = [];
  for (const source of planSources().filter((s) => s.recurring)) {
    const c = columnsOf(source);
    const live = source.held.joined?.live ?? [];
    if (!c?.state || !live.length) continue;
    const view = visibleSource(orgReader(db), source.held, "h");
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    const began = (db as Kysely<any>)
      .selectFrom(view)
      .select([
        sql<string>`${sql.ref(`h.${c.person}`)}`.as("person_id"),
        sql<string>`min(least(h.created_at, ${c.from ? sql.ref(`h.${c.from}`) : sql`h.created_at`}))`.as(
          "began",
        ),
      ])
      .groupBy(`h.${c.person}`)
      .having(sql<boolean>`bool_or(${sql.ref(`h.${c.state}`)} IN (${sql.join([...live])}))`);
    const { rows } = await sql<{ person_id: string; years: number; at: string }>`
      SELECT b.person_id, y.years, y.at FROM (${began}) b
      JOIN core_person p ON p.id = b.person_id AND p.deleted_at IS NULL
      CROSS JOIN LATERAL (SELECT n.years, ((b.began AT TIME ZONE ${timezone})
          + make_interval(years => n.years)) AT TIME ZONE ${timezone} AS at
        FROM unnest(CAST(${`{${years.join(",")}}`} AS int[])) AS n (years)) y
      WHERE y.at > CAST(${since} AS timestamptz) AND y.at <= CAST(${now} AS timestamptz)
        AND NOT EXISTS (SELECT 1 FROM core_milestone m
          WHERE m.person_id = b.person_id AND m.unit = 'years' AND m.reached = y.years)
      LIMIT 100`.execute(db);
    for (const row of rows) {
      out.push({
        personId: row.person_id,
        unit: "years",
        reached: Number(row.years),
        at: new Date(row.at).toISOString(),
      });
    }
  }
  return out;
}

/** Writes down that they reached it, with what it gives, in the calling batch. */
export async function reach(
  ctx: HandlerContext,
  settings: StoredRewards,
  one: Reached,
): Promise<string | null> {
  const set = settings.milestones.find((m) => m.unit === one.unit && m.at === one.reached);
  if (!settings.milestonesOn || !set) return null;
  const id = newId("milestone");
  ctx.write(
    ctx.db.insertInto("core_milestone").values({
      id,
      person_id: one.personId,
      unit: one.unit,
      reached: one.reached,
      at: one.at,
      shout: set.shoutOut ? "waiting" : "none",
      created_at: ctx.now,
    }),
  );
  await tellPerson(ctx, "milestone", id, one.personId);
  await addReward(ctx, { personId: one.personId, why: "milestone", milestoneId: id }, set.give);
  return id;
}

/**
 * The next shout-out to post, claimed in the calling batch: a first name and last initial, asked of the
 * visibility seam now. Whoever has not said yes, and anybody under 18, is never answered.
 */
export async function nextShoutOut(ctx: HandlerContext) {
  const list = listing("shoutOuts");
  if (!list) return null;
  const row = await ctx.db
    .selectFrom("core_milestone as m")
    .innerJoin("core_person as p", "p.id", "m.person_id")
    .select(["m.id", "m.unit", "m.reached"])
    .select(["p.given_name", "p.family_name", "p.display_name"])
    .where("m.shout", "=", "waiting")
    .where("m.created_at", ">", before(ctx.now, RECENT_MS))
    .where(sql<boolean>`${grown(sql`p`)} AND ${saidYes(list, sql`p.id`)}`)
    // Never under 18, also where the business lets somebody younger sign for themselves.
    .where(
      sql<boolean>`NOT EXISTS (SELECT 1 FROM core_person_birth_date b WHERE b.person_id = p.id
        AND core_age_on(b.birth_date, core_business_day(CAST(${ctx.now} AS timestamptz))) < 18)`,
    )
    .orderBy("m.created_at")
    .orderBy("m.id")
    .limit(1)
    .executeTakeFirst();
  if (!row) return null;
  ctx.write(
    ctx.db
      .updateTable("core_milestone")
      .set({ shout: "said" })
      .where("id", "=", row.id)
      .where("shout", "=", "waiting"),
  );
  return {
    id: row.id,
    name: shortName(row.given_name, row.family_name, row.display_name),
    unit: row.unit,
    reached: Number(row.reached),
  };
}

/** Those nobody posted in time are let go. */
export async function letShoutOutsGo(db: Db, now: string): Promise<void> {
  await db
    .updateTable("core_milestone")
    .set({ shout: "let_go" })
    .where("shout", "=", "waiting")
    .where("created_at", "<=", before(now, RECENT_MS))
    .execute();
}

/** Of these people, whose visit at `day` is one of the milestones: today's, or the one they come for. */
export async function onTheDay(
  db: Db,
  settings: StoredRewards,
  people: readonly string[],
  day: { from: string; until: string },
): Promise<{ personId: string; visits: number }[]> {
  const at = new Set(settings.milestones.filter((m) => m.unit === "visits").map((m) => m.at));
  if (!settings.milestonesOn || !at.size || !people.length) return [];
  const { rows } = await sql<{ person_id: string; was: string; there: string }>`
    SELECT p.id AS person_id,
      count(v.id) FILTER (WHERE v.at < CAST(${day.from} AS timestamptz)) AS was,
      count(v.id) FILTER (WHERE v.at >= CAST(${day.from} AS timestamptz)
        AND v.at < CAST(${day.until} AS timestamptz)) AS there
    FROM core_person p LEFT JOIN core_visit v ON v.person_id = p.id
    WHERE p.id IN (${jsonList([...people])}) GROUP BY p.id`.execute(db);
  return rows.flatMap((row) => {
    // Not in yet: the visit they come for. In twice today: either of them.
    const last = Number(row.was) + Math.max(1, Number(row.there));
    for (let n = Number(row.was) + 1; n <= last; n++) {
      if (at.has(n)) return [{ personId: row.person_id, visits: n }];
    }
    return [];
  });
}
