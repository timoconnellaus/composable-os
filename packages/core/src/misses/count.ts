// How many late cancels and no-shows one Person has (stage 164, ADR 2240): the free ones used this
// year, and those of the last days that may stop them booking ahead. Counted from the bookings
// themselves each time, so letting someone off, or a booking put right, takes it off by itself.

import type { CoreDatabase } from "@composable-os/db";
import type { FreeYear } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { objectTableOf } from "../extensions/schema.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { localDateStart, localDaysBefore, localParts } from "../time/local.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import {
  type CancelRule,
  guestField,
  type MissKind,
  type MissSettings,
  withChildField,
} from "./rule.ts";

type DbContext = Pick<HandlerContext, "db">;

/** The column of one of the object's own fields. */
export function columnOf(object: ObjectDefinition, name: string): string {
  const field = object.fields.find((f) => f.name === name);
  const column = field ? viewColumnOf(field) : null;
  if (!column) throw new Error(`${object.name}.${name} has no column`);
  return column;
}

const statesOf = (rule: CancelRule, kind: MissKind) =>
  (kind === "late" ? [rule.late, rule.back.late] : [rule.missed, rule.back.missed]).filter(
    (s): s is string => s !== undefined,
  );

/** The outcomes that count towards too many: a free one was still missed. */
const COUNTED = ["used", "fee", "free"] as const;

interface MissQuery {
  personId: string;
  outcomes: readonly string[];
  /** Missed at or after this, and before `until`. */
  since: string;
  until?: string;
  kind?: MissKind;
  /** A booking left out: the one being settled. */
  except?: string;
  /**
   * Those not settled yet are counted too, unless it is known already that they cost nothing: the
   * ones missed before this moment, or every one of them.
   */
  due?: { before?: string };
}

/** How many of the Person's bookings were settled so. */
export async function countMisses(
  ctx: DbContext,
  object: ObjectDefinition,
  rule: CancelRule,
  query: MissQuery,
): Promise<number> {
  const col = (name: string) => sql.ref(`r.${columnOf(object, name)}`);
  const person = object.personRules?.person as string;
  const states = query.kind ? statesOf(rule, query.kind) : null;
  const state = col(object.states?.field as string);
  // Paid for on its own, or paid at the desk: it takes no free one and has no fee.
  const order = object.sellable?.moves?.order;
  const waived = object.allowance?.kind === "spender" ? object.allowance.waived : undefined;
  // An adult's place given back with a child's: the child's is the one that counts.
  const together = withChildField(object);
  const due = query.due
    ? sql`OR (${col("missOutcome")} IS NULL AND ${col("missWhy")} IS NULL
        AND ${state} IN (${sql.join([rule.late, rule.missed].filter((s) => s !== undefined))})
        ${query.due.before ? sql`AND CAST(${col("missedAt")} AS timestamptz) < CAST(${query.due.before} AS timestamptz)` : sql``}
        ${query.kind && order ? sql`AND ${col(order)} IS NULL` : sql``}
        ${query.kind && waived ? sql`AND ${col(waived)} IS NOT TRUE` : sql``})`
    : sql``;
  const guest = guestField(object);
  const { rows } = await sql<{ n: number }>`
    SELECT count(*) AS n FROM ${sql.table(object.source)} r
    WHERE ${col(person)} = ${query.personId}
      AND (${col("missOutcome")} IN (${sql.join([...query.outcomes])}) ${due})
      AND CAST(${col("missedAt")} AS timestamptz) >= CAST(${query.since} AS timestamptz)
      ${query.until ? sql`AND CAST(${col("missedAt")} AS timestamptz) < CAST(${query.until} AS timestamptz)` : sql``}
      ${states ? sql`AND ${state} IN (${sql.join(states)})` : sql``}
      ${together ? sql`AND NOT (${col(together)} IS TRUE AND ${state} IN (${sql.join(statesOf(rule, "late"))}))` : sql``}
      ${guest ? sql`AND ${col(guest)} IS NULL` : sql``}
      ${query.except ? sql`AND r.id <> ${query.except}` : sql``}`.execute(ctx.db);
  return Number(rows[0]?.n ?? 0);
}

/** The day someone joined: their first plan's, else when they became a Person here. */
async function joinedAt(db: Kysely<CoreDatabase>, personId: string): Promise<string | null> {
  const plan = await db
    .selectFrom("core_subscription")
    .select("created_at")
    .where("holder_person_id", "=", personId)
    .orderBy("created_at")
    .limit(1)
    .executeTakeFirst();
  if (plan) return plan.created_at;
  const person = await db
    .selectFrom("core_person")
    .select("created_at")
    .where("id", "=", personId)
    .executeTakeFirst();
  return person?.created_at ?? null;
}

/** The year `at` falls in, in `zone`: [from, until) as instants, and what a person calls it. */
export function freeYearOf(
  at: string,
  zone: string,
  year: FreeYear,
  joined: string | null,
): { from: string; until: string; label: string } {
  const now = localParts(at, zone);
  const start =
    year === "joined" && joined
      ? localParts(joined, zone)
      : { month: year === "jul" ? 7 : 1, day: 1 };
  const passed = now.month > start.month || (now.month === start.month && now.day >= start.day);
  const first = passed ? now.year : now.year - 1;
  const begins = (y: number) =>
    new Date(localDateStart({ year: y, month: start.month, day: start.day }, zone)).toISOString();
  return {
    from: begins(first),
    until: begins(first + 1),
    label: start.month === 1 && start.day === 1 ? String(first) : `${first} to ${first + 1}`,
  };
}

export interface FreeLeft {
  allowed: number;
  used: number;
  label: string;
}

/**
 * The free ones of the year `at` is in. The count left empty is one once a fee applies, else none.
 * Null when the rule has none, or the booking is one nothing is charged for.
 */
export async function freeOnes(
  ctx: DbContext,
  object: ObjectDefinition,
  rule: CancelRule,
  settings: MissSettings,
  asked: {
    personId: string;
    at: string;
    zone: string;
    kind: MissKind;
    /** One being settled: only those missed before it come first. Left out, all that are due do. */
    before?: string;
    /** Whether a fee applies at all: what an empty count means. */
    fees: boolean;
    except?: string;
  },
): Promise<FreeLeft | null> {
  const { free } = settings;
  if (!free) return null;
  const allowed = Math.max(0, Math.trunc(free.count ?? (asked.fees ? 1 : 0)));
  if (!allowed) return null;
  const joined = free.year === "joined" ? await joinedAt(ctx.db, asked.personId) : null;
  const year = freeYearOf(asked.at, asked.zone, free.year, joined);
  const used = await countMisses(ctx, object, rule, {
    personId: asked.personId,
    outcomes: ["free"],
    since: year.from,
    until: year.until,
    due: asked.before ? { before: asked.before } : {},
    ...(free.each ? { kind: asked.kind } : {}),
    ...(asked.except ? { except: asked.except } : {}),
  });
  return { allowed, used, label: year.label };
}

/** When the misses that may still stop someone are counted from: the last days, or their last stop. */
async function countFrom(
  ctx: DbContext,
  personId: string,
  days: number,
  zone: string,
  now: string,
): Promise<string> {
  const from = new Date(localDaysBefore(Date.parse(now), days, zone)).toISOString();
  // What stopped them once does not stop them again: the count starts afresh after each stop, but
  // not after one the host ended itself because staff let them off (settle.ts).
  const last = await ctx.db
    .selectFrom("core_person_stop")
    .select("starts_at")
    .where("person_id", "=", personId)
    .where("kind", "=", "missed")
    .where((eb) => eb.or([eb("ended_at", "is", null), eb("ended_by", "is not", null)]))
    .orderBy("starts_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return last && last.starts_at > from ? last.starts_at : from;
}

/** How many of the last days count towards too many. */
export async function missesNow(
  ctx: DbContext,
  object: ObjectDefinition,
  rule: CancelRule,
  settings: MissSettings,
  asked: {
    personId: string;
    zone: string;
    now: string;
    except?: string;
    sinceStart?: string;
    due?: boolean;
  },
): Promise<number> {
  if (!settings.tooMany) return 0;
  return countMisses(ctx, object, rule, {
    personId: asked.personId,
    outcomes: COUNTED,
    since:
      asked.sinceStart ??
      (await countFrom(ctx, asked.personId, settings.tooMany.days, asked.zone, asked.now)),
    ...(asked.due ? { due: {} } : {}),
    ...(asked.except ? { except: asked.except } : {}),
  });
}

/**
 * The statement that fails a settling at commit when the booking was settled meanwhile, or when
 * another of the Person's was: two at once can't both be the free one.
 */
export function unsettledGuard(
  ctx: DbContext,
  object: ObjectDefinition,
  id: string,
  personId: string | null,
  settled: number,
) {
  const table = objectTableOf(object.name);
  const col = (name: string) => sql.ref(columnOf(object, name));
  const person = object.personRules?.person as string;
  return sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected)
    SELECT 'unmoved', CAST(${object.name} AS text), CAST(${id} AS text), -1
    WHERE NOT EXISTS (SELECT 1 FROM ${sql.table(table as string)} WHERE id = ${id} AND ${col("missOutcome")} IS NULL)
      OR (SELECT count(*) FROM ${sql.table(table as string)}
        WHERE ${col(person)} = ${personId} AND ${col("missOutcome")} IS NOT NULL) <> ${settled}`.compile(
    ctx.db,
  );
}

/**
 * Fails the batch at commit when what a miss came to is no longer what was read: it was settled, or
 * someone was let off, meanwhile. Settling a fee moves no state, so `queueStillInState` alone would
 * let a write planned before it go over it, with the charge left standing. The host's own check, so it
 * reads for the whole business, whoever is asking.
 */
export function queueOutcomeStill(
  ctx: Pick<HandlerContext, "db" | "write" | "simulation">,
  object: ObjectDefinition,
  id: string,
  outcome: unknown,
): void {
  if (ctx.simulation) return;
  const read = typeof outcome === "string" && outcome ? outcome : null;
  ctx.write(
    sql`INSERT INTO core_write_guard (kind, object_type, record_id, expected)
      SELECT 'unmoved', CAST(${object.name} AS text), CAST(${id} AS text), -1
      WHERE NOT EXISTS (SELECT 1 FROM ${visibleSource(orgReader(ctx.db), object, "r")} WHERE r.id = ${id}
        AND ${sql.ref(`r.${columnOf(object, "missOutcome")}`)} IS NOT DISTINCT FROM CAST(${read} AS text))`.compile(
      ctx.db,
    ),
  );
}

/** How many of the Person's bookings are settled, for `unsettledGuard`. */
export async function settledCount(
  ctx: DbContext,
  object: ObjectDefinition,
  personId: string | null,
): Promise<number> {
  const table = objectTableOf(object.name);
  const col = (name: string) => sql.ref(columnOf(object, name));
  const person = object.personRules?.person as string;
  const { rows } = await sql<{ n: number }>`SELECT count(*) AS n
    FROM ${sql.table(table as string)}
    WHERE ${col(person)} = ${personId} AND ${col("missOutcome")} IS NOT NULL`.execute(ctx.db);
  return Number(rows[0]?.n ?? 0);
}

/** Whose next payment a fee goes on: whoever pays for the Person's plan, else a child's parent. */
export async function payerOf(
  db: Kysely<CoreDatabase>,
  personId: string,
  madeBy: string | null,
): Promise<string> {
  const plan = await db
    .selectFrom("core_subscription")
    .select("payer_person_id")
    .where("holder_person_id", "=", personId)
    .where("payer_person_id", "is not", null)
    .where("state", "in", ["trialing", "active", "past_due", "paused"])
    .orderBy("created_at", "desc")
    .limit(1)
    .executeTakeFirst();
  return plan?.payer_person_id ?? madeBy ?? personId;
}
