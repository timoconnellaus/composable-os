// Who is on a list and who has stopped coming (stage 173, ADR 2334): what a coach sees beside each
// name on a class's list, and the people paying for a plan who have not been in for so many days.
//
// The marks are yes or no and nothing else: never a birth date, never an amount. A child's birthday
// is not marked at all (a child's dates are for the parent and the staff who need them).
import { addDays } from "@composable-os/sdk/display";
import { sql } from "kysely";
import { z } from "zod";
import { isMinor, NO_PERSON, peopleFacts } from "../agreements/due.ts";
import { healthListOf } from "../agreements/health-list.ts";
import { ForbiddenError, NotFoundError } from "../errors.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { debts } from "../owing/owed.ts";
import { peopleMay } from "../person-stops/may.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { loadTimezone } from "../settings.ts";
import { localParts, wallClockToInstant } from "../time/local.ts";
import { visibleSource } from "../visibility/index.ts";

const DAY_MS = 86_400_000;
/** The most people one read of who stopped coming looks at, longest away first. */
const STOPPED_SCAN = 500;

export const personListMarks = defineOperation({
  name: "person.listMarks",
  description:
    "For a list a pack declares (healthNotes on its object: a class's bookings): which of the " +
    "People on it are here for the first time, have their birthday on the day (never said of a " +
    "child), and owe money. Yes or no only, never a date or an amount. Pack code only. Read-only.",
  input: z.object({
    // Named as agreement.listHealthNotes names them, so a role's today limit holds both alike.
    records: z.string().min(1).max(80).describe("The calling pack's object (bookings.booking)"),
    value: z.string().min(1).max(64).describe("The list's own record (the class's id)"),
    at: z.string().datetime({ offset: true }).describe("When the list is for: the class's start"),
  }),
  output: z.object({
    marks: z.array(
      z.object({
        personId: z.string(),
        firstTime: z.boolean(),
        birthday: z.boolean(),
        owes: z.boolean(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  actors: ["extension"],
  mcp: { expose: false },
  redactResult: ["marks"],
  async handler(input, ctx) {
    const target = healthListOf(input.records);
    if (!target || target.object.extension !== ctx.extension?.id) {
      throw new ForbiddenError("These marks are read for a list the calling pack declares only");
    }
    const parent = await ctx.db
      .selectFrom(visibleSource(ctx, target.parent, "r"))
      .select("r.id")
      .where("r.id", "=", input.value)
      .executeTakeFirst();
    if (!parent) throw new NotFoundError(target.parent.name, input.value);
    const { rows } = await sql<{ p: string | null }>`
      SELECT DISTINCT ${sql.ref(target.personColumn)} AS p FROM ${sql.table(target.object.source)}
      WHERE ${sql.ref(target.listColumn)} = ${input.value} LIMIT 400`.execute(ctx.db);
    const ids = rows.map((r) => r.p).filter((p): p is string => typeof p === "string" && !!p);
    if (!ids.length) return { marks: [] };
    const { timezone: zone } = await loadTimezone(ctx.db);
    const day = localParts(input.at, zone);
    const dayStart = new Date(
      wallClockToInstant({ year: day.year, month: day.month, day: day.day }, zone),
    ).toISOString();
    const people = jsonList(ids);
    const [visited, came, births, facts, owed] = await Promise.all([
      ctx.db
        .selectFrom("core_visit")
        .select("person_id")
        .distinct()
        .where("person_id", "in", people)
        .where("at", "<", dayStart)
        .execute(),
      cameToAnother(ctx, target, ids, input.value),
      ctx.db
        .selectFrom("core_person")
        .select(["id", "birth_day", "birth_month"])
        .where("id", "in", people)
        .execute(),
      peopleFacts(ctx.db, ids, ctx.now),
      debts(ctx.db, ctx.now, ids),
    ]);
    const been = new Set([...visited.map((v) => v.person_id), ...came]);
    const owing = new Set(owed.map((d) => d.personId));
    const born = new Set(
      births.filter((b) => isBirthday(b.birth_day, b.birth_month, day)).map((b) => b.id),
    );
    return {
      marks: ids.map((personId) => ({
        personId,
        firstTime: !been.has(personId),
        birthday: born.has(personId) && !isMinor(facts.get(personId) ?? NO_PERSON),
        owes: owing.has(personId),
      })),
    };
  },
});

/** The 29th of February is kept on the 28th in a year without one. */
function isBirthday(
  day: number | null,
  month: number | null,
  on: { year: number; month: number; day: number },
): boolean {
  if (day === null || month === null) return false;
  const leap = new Date(Date.UTC(on.year, 1, 29)).getUTCMonth() === 1;
  const kept = month === 2 && day === 29 && !leap ? 28 : day;
  return month === on.month && kept === on.day;
}

/** Who already came to another record of the same kind: ticked in before visits were kept. */
async function cameToAnother(
  ctx: Pick<HandlerContext, "db">,
  target: NonNullable<ReturnType<typeof healthListOf>>,
  ids: readonly string[],
  value: string,
): Promise<string[]> {
  const { object } = target;
  const state = object.personRules?.came?.state;
  const field = object.fields.find((f) => f.name === object.states?.field);
  const column = field ? viewColumnOf(field) : null;
  if (!state || !column) return [];
  const { rows } = await sql<{ p: string }>`
    SELECT DISTINCT ${sql.ref(target.personColumn)} AS p FROM ${sql.table(object.source)}
    WHERE ${sql.ref(target.personColumn)} IN ${jsonList(ids)} AND ${sql.ref(column)} = ${state}
      AND ${sql.ref(target.listColumn)} <> ${value}`.execute(ctx.db);
  return rows.map((r) => r.p);
}

export const visitStopped = defineOperation({
  name: "visit.stopped",
  description:
    "People with a plan running who have not been in for so many days, longest away first, and " +
    "when they last came (null: not since the plan began). Left out: someone on hold, whose plan " +
    "is paused, or who is already leaving. Empty until the business has kept visits for that " +
    "many days. Read-only.",
  input: z.object({
    days: z.number().int().min(1).max(365).describe("No visit in this many days"),
    limit: z.number().int().min(1).max(100).default(50),
  }),
  output: z.object({
    items: z.array(
      z.object({
        personId: z.string(),
        name: z.string(),
        lastAt: z.string().nullable(),
        since: z.string().describe("When they last came, or when the plan began"),
        days: z.number().describe("Whole days since then"),
        plan: z.string(),
      }),
    ),
  }),
  permission: "records:read",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    const { timezone: zone } = await loadTimezone(ctx.db);
    // By the business's own days: someone in on a Monday evening is ten days away the whole of
    // the Thursday after next, whatever time staff look.
    const after = addDays(localParts(ctx.now, zone).date, 1 - input.days);
    const [year, month, day] = after.split("-").map(Number) as [number, number, number];
    const before = new Date(wallClockToInstant({ year, month, day }, zone)).toISOString();
    const first = await ctx.db
      .selectFrom("core_visit")
      .select((eb) => eb.fn.min("at").as("at"))
      .executeTakeFirst();
    if (!first?.at || new Date(first.at).toISOString() >= before) return { items: [] };
    const holder = sql<string>`COALESCE(s.holder_person_id, s.payer_person_id)`;
    const last = sql<string | null>`(SELECT max(v.at) FROM core_visit v WHERE v.person_id = p.id)`;
    const rows = await ctx.db
      .selectFrom("core_subscription as s")
      .innerJoin(visibleSource(ctx, "person", "p"), (join) => join.on("p.id", "=", holder))
      .select([
        "p.id",
        "p.display_name as name",
        sql<string>`min(s.plan_title)`.as("plan"),
        sql<string>`min(s.created_at)`.as("began"),
        last.as("last_at"),
      ])
      .where("s.state", "in", ["trialing", "active", "past_due"])
      .where("s.cancel_at_period_end", "=", 0)
      .where("s.cancel_at", "is", null)
      .groupBy(["p.id", "p.display_name"])
      .having(sql`GREATEST(${last}, min(s.created_at))`, "<", before)
      .orderBy(sql`GREATEST(${last}, min(s.created_at))`)
      .orderBy("p.id")
      .limit(STOPPED_SCAN)
      .execute();
    const may = await peopleMay(
      ctx.db,
      rows.map((r) => r.id),
      ctx.now,
    );
    const today = Date.parse(`${localParts(ctx.now, zone).date}T00:00:00Z`);
    return {
      items: rows
        // Someone staff put on hold, or whose membership is suspended, is meant to be away.
        .filter((r) => !may.get(r.id)?.reasons.some((why) => why.kind !== "owing"))
        .slice(0, input.limit)
        .map((r) => {
          const lastAt = r.last_at ? new Date(r.last_at).toISOString() : null;
          const began = new Date(r.began).toISOString();
          const since = lastAt && lastAt > began ? lastAt : began;
          return {
            personId: r.id,
            name: r.name,
            lastAt,
            since,
            days: Math.round(
              (today - Date.parse(`${localParts(since, zone).date}T00:00:00Z`)) / DAY_MS,
            ),
            plan: r.plan,
          };
        }),
    };
  },
});

export const comingOperations = [personListMarks, visitStopped] as const;
