// Waitlists on capacity claimants (stage 31a step 5, ADR 0520). A claimant that declares
// `claims.waitlist` (a booking) may wait for a full class: a record in the waitlist's state holds
// no place and spends nothing. The transition engine calls `waitlistMove` on every move of one,
// in the write's own batch, for every actor:
//
//   into the waiting state (a join)        refused unless the class is full when the batch commits
//                                         (a guard, migration 0610) and before the cut-off
//   a place given back (out of held or     before the cut-off, the same batch hands it to the
//   confirmed), while anyone waits          waitlist: a held claim `for_type 'waitlist'`, made
//                                         by conditional statements (no read), so nobody booking
//                                         directly can take it
//   waiting into the promote state (host)  one waitlist hold given back first, then the waiter's
//                                         own claim made as any other (claimants.ts): net nothing,
//                                         and with no hold left the claim fails on a full class
//   waiting into anything else (leaving)   when nobody else waits, the waitlist's holds go back
//
// Promotion itself is a host step from a current read (ADR 0437): operations/waitlist.ts and the
// minute cron. A hold nobody can take, and every hold from the cut-off on, is given back there.
// A business may have its places offered instead of given (stage 165): waitlist-offers.ts.
import { CompiledQuery, type Kysely } from "kysely";
import { ConflictError, ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import type { ClaimsDefinition, ObjectDefinition, WaitlistDefinition } from "../fields/types.ts";
import { newId } from "../ids.ts";
import type { HandlerContext } from "../operation.ts";
import { unmovedGuards } from "../records/states.ts";
import { boundMoment, pathReader, staffOnlySet, windowNumber } from "../records/windows.ts";
import { guardStatement } from "../recurring/bookkeeping.ts";
import { orgReader } from "../visibility/index.ts";
import { settleOnClaim } from "./keeps.ts";
import { creditSimulatedClaim, readCounter } from "./records.ts";

/** The ids of a claimant record's live (held or confirmed) claims now. */
async function liveClaimIds(
  db: HandlerContext["db"],
  object: string,
  id: string,
): Promise<string[]> {
  const rows = await db
    .selectFrom("core_capacity_claim")
    .select("id")
    .where("for_type", "=", object)
    .where("for_id", "=", id)
    .where("state", "in", ["held", "confirmed"])
    .execute();
  return rows.map((r) => r.id);
}

/** How many waitlist holds `t`'s waitlist has on `on` now. */
export async function holdsOn(
  db: HandlerContext["db"],
  t: { object: ObjectDefinition; claims: ClaimsDefinition },
  on: string,
): Promise<number> {
  const row = await db
    .selectFrom("core_capacity_claim")
    .select((eb) => eb.fn.countAll<number>().as("n"))
    .where("object_type", "=", t.claims.object)
    .where("record_id", "=", on)
    .where("for_type", "=", WAITLIST_FOR)
    .where("for_id", "=", t.object.name)
    .where("state", "=", "held")
    .executeTakeFirst();
  return Number(row?.n ?? 0);
}

/** The `for_type` of a waitlist's holds; their `for_id` is the claimant object. */
export const WAITLIST_FOR = "waitlist";

/** A claimant object with a waitlist, and the columns its statements read. */
export interface WaitlistTarget {
  object: ObjectDefinition;
  claims: ClaimsDefinition;
  waitlist: WaitlistDefinition;
  /** The claimant's live-records view and its relation and state columns. */
  source: string;
  onColumn: string;
  stateColumn: string;
  /** The column of `passedOverAt`, when declared: which waiters a hold has already tried. */
  passedOverColumn?: string | undefined;
  /** The column of `order`, when declared: who is next where it is set (ADR 2252). */
  orderColumn?: string | undefined;
  /** The columns of an ask, when places may be offered (ADR 2250). */
  offers?: { answerBy: string; answer: string; toldAt: string } | undefined;
}

/** The waitlist of a claimant object, or null when it declares none. */
export function waitlistOf(object: ObjectDefinition): WaitlistTarget | null {
  const claims = object.claims;
  const waitlist = claims?.waitlist;
  const stateField = object.states?.field;
  if (!claims || !waitlist || !stateField) return null;
  const onColumn = object.fields.find((f) => f.name === claims.on)?.column;
  const stateColumn = object.fields.find((f) => f.name === stateField)?.column;
  if (!onColumn || !stateColumn) return null;
  const columnOf = (name: string | undefined) =>
    name === undefined ? undefined : object.fields.find((f) => f.name === name)?.column;
  const passedOverColumn = columnOf(waitlist.passedOverAt);
  const orderColumn = columnOf(waitlist.order);
  const answerBy = columnOf(waitlist.offers?.answerBy);
  const answer = columnOf(waitlist.offers?.answer);
  const toldAt = columnOf(waitlist.offers?.toldAt);
  return {
    object,
    claims,
    waitlist,
    source: object.source,
    onColumn,
    stateColumn,
    ...(passedOverColumn ? { passedOverColumn } : {}),
    ...(orderColumn ? { orderColumn } : {}),
    ...(answerBy && answer && toldAt ? { offers: { answerBy, answer, toldAt } } : {}),
  };
}

/** The claimant object (with a waitlist) a waitlist hold was made for, by its `for_id`. */
export function requireWaitlist(objectName: string): WaitlistTarget {
  const object = getObject(objectName);
  const target = object ? waitlistOf(object) : null;
  if (!target) {
    throw new ValidationError(`${objectName} has no waitlist`, { field: "object" });
  }
  return target;
}

export const ident = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** SQL: a waiter's place in the queue as a moment, on the table alias `w`; the id breaks a tie. */
export function orderSql(t: WaitlistTarget): string {
  return t.orderColumn ? `coalesce(w.${ident(t.orderColumn)}, w.created_at)` : "w.created_at";
}

/** SQL: `w` has been asked about a place, may still say yes and has not answered (bound: now). */
export function askedSql(t: WaitlistTarget): string {
  if (!t.offers) return "(false AND CAST(? AS timestamptz) IS NULL)";
  return `(w.${ident(t.offers.answer)} IS NULL AND w.${ident(t.offers.answerBy)} > CAST(? AS timestamptz))`;
}

/** SQL: how many waiters on `on` are being asked (bound: on, waiting state, now). */
function askedCountSql(t: WaitlistTarget): string {
  return `(SELECT count(*) FROM ${ident(t.source)} w WHERE w.${ident(t.onColumn)} = ? AND w.${ident(t.stateColumn)} = ? AND ${askedSql(t)})`;
}

/** SQL: someone other than `except` waits on `on` (bound: on, waiting state, except). */
function waitersSql(t: WaitlistTarget): string {
  return `EXISTS (SELECT 1 FROM ${ident(t.source)} w WHERE w.${ident(t.onColumn)} = ? AND w.${ident(t.stateColumn)} = ? AND w.id != ?)`;
}

/**
 * When promotion stops for a claimant record as `values` leave it (its cut-off, ms), or null
 * when it cannot be worked out (then nobody is promoted and nothing is handed on).
 */
export async function cutoffOf(
  ctx: Pick<HandlerContext, "db">,
  t: WaitlistTarget,
  values: Record<string, unknown>,
): Promise<number | null> {
  const org = orgReader(ctx.db);
  return boundMoment(org, pathReader(org, t.object, values), t.waitlist.until);
}

/** Whether `now` is before the cut-off for a claimant record as `values` leave it. */
export async function beforeCutoff(
  ctx: HandlerContext,
  t: WaitlistTarget,
  values: Record<string, unknown>,
): Promise<boolean> {
  const cutoff = await cutoffOf(ctx, t, values);
  return cutoff !== null && Date.parse(ctx.now) < cutoff;
}

/**
 * The statements that hand one place on `on` to the waitlist when the claimant record `claimant`
 * gave a place back on it in this batch, and anyone other than it is waiting there: a waitlist
 * hold, and with it the counter's held up by one, so both happen or neither does. Only while the
 * place is still free: one that came free where more had a place than it takes now (a coach is
 * away, ADR 2333) is kept back and goes to nobody. Keyed to the claim really released, not to the
 * state change (ADR 0520): `claims` are the ids of the record's claims that were live when the
 * write was planned, and the condition is that one of them is now released, at `now`, on `on`. A
 * claim goes from live to released once, so only the batch that released it can match. A record
 * holding nothing (an erased Person's booking, kept anonymous) has no live claim, and is given no
 * hand-on.
 */
export function handOnStatements(
  t: WaitlistTarget,
  on: string,
  claimant: string,
  claims: readonly string[],
  id: string,
  now: string,
): CompiledQuery[] {
  // The claims, a JSON array bound as one value; Postgres reads a bound instant in a SELECT list
  // as text, so it is named.
  const ids = "(SELECT v FROM jsonb_array_elements_text(CAST(? AS jsonb)) AS v)";
  const at = "CAST(? AS timestamptz)";
  const released = `EXISTS (SELECT 1 FROM core_capacity_claim r WHERE r.id IN ${ids} AND r.object_type = ? AND r.record_id = ? AND r.state = 'released' AND r.released_at = ?)`;
  const free =
    "EXISTS (SELECT 1 FROM core_capacity k WHERE k.object_type = ? AND k.record_id = ? AND (k.places IS NULL OR k.held + k.taken < k.places))";
  const conditions = `${released} AND ${waitersSql(t)} AND ${free}`;
  const params = [
    ...[JSON.stringify(claims), t.claims.object, on, now, on, t.waitlist.state, claimant],
    ...[t.claims.object, on],
  ];
  return [
    CompiledQuery.raw(
      `INSERT INTO core_capacity_claim (id, object_type, record_id, pool_object_type, pool_record_id, quantity, state, for_type, for_id, created_at, updated_at) SELECT ?, ?, ?, NULL, NULL, 1, 'held', ?, ?, ${at}, ${at} WHERE ${conditions}`,
      [id, t.claims.object, on, WAITLIST_FOR, t.object.name, now, now, ...params],
    ),
    CompiledQuery.raw(
      "UPDATE core_capacity SET held = held + 1, updated_at = ? WHERE object_type = ? AND record_id = ? AND EXISTS (SELECT 1 FROM core_capacity_claim h WHERE h.id = ?)",
      [now, t.claims.object, on, id],
    ),
  ];
}

/**
 * The statements that hand places which came free with nobody giving one back (a coach added, the
 * places kept for staff let go, ADR 2333) to the waitlist, one for each who waits and has none
 * held for them yet. Nothing where it has no waitlist, or from its cut-off on.
 */
export async function handOnFree(
  ctx: HandlerContext,
  claimant: ObjectDefinition,
  on: string,
): Promise<CompiledQuery[]> {
  const t = waitlistOf(claimant);
  if (!t || !(await beforeCutoff(ctx, t, { [t.claims.on]: on }))) return [];
  const hold = [t.claims.object, on, WAITLIST_FOR, t.object.name];
  return [
    CompiledQuery.raw(
      `WITH n AS (
        SELECT greatest(0, least(
          k.places - k.held - k.taken,
          (SELECT count(*) FROM ${ident(t.source)} w WHERE w.${ident(t.onColumn)} = ? AND w.${ident(t.stateColumn)} = ?)
            - (SELECT count(*) FROM core_capacity_claim c WHERE c.object_type = ? AND c.record_id = ? AND c.for_type = ? AND c.for_id = ? AND c.state = 'held')
        )) AS free FROM core_capacity k WHERE k.object_type = ? AND k.record_id = ? AND k.places IS NOT NULL
      ), counted AS (
        UPDATE core_capacity SET held = held + n.free FROM n WHERE object_type = ? AND record_id = ? AND n.free > 0
      )
      INSERT INTO core_capacity_claim (id, object_type, record_id, quantity, state, for_type, for_id, created_at, updated_at)
      SELECT CAST(? AS text) || '_' || i, ?, ?, 1, 'held', ?, ?, CAST(? AS timestamptz), CAST(? AS timestamptz) FROM n, generate_series(1, n.free) AS i`,
      [
        ...[on, t.waitlist.state, ...hold],
        ...[t.claims.object, on, t.claims.object, on],
        ...[newId("capacityClaim"), ...hold, ctx.now, ctx.now],
      ],
    ),
  ];
}

/**
 * After an erase gave back every place a claimant record held (records/erase-stores.ts): hand
 * one on to the waitlist as a move out of a claiming state would, before the cut-off (ADR 0520).
 */
export async function handOnAfterRelease(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<void> {
  const t = waitlistOf(object);
  if (!t) return;
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const row = (await (ctx.db as Kysely<any>)
    .selectFrom(t.source)
    .select(t.onColumn)
    .where("id", "=", id)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  const on = row?.[t.onColumn];
  if (typeof on !== "string" || !on) return;
  // Read before the erase's batch runs: the claims it is about to release.
  const claims = await liveClaimIds(ctx.db, object.name, id);
  if (!claims.length) return;
  await settleOnClaim(ctx, object, id, { [t.claims.on]: on }, false);
  if (!(await beforeCutoff(ctx, t, { [t.claims.on]: on }))) return;
  ctx.write(...handOnStatements(t, on, id, claims, newId("capacityClaim"), ctx.now));
}

/**
 * Erasing a waiter's Person takes the waiter out of the queue (ADR 0520): nobody can be promoted
 * into a place for no one, and those behind move up. For a record of a claimant with a waitlist
 * that is waiting now, the statements to queue in the erase's batch after it is deleted (the
 * waitlist's holds go back if nobody else waits); null when it is not waiting.
 */
export async function erasedWaiter(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<CompiledQuery[] | null> {
  const t = waitlistOf(object);
  if (!t) return null;
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const row = (await (ctx.db as Kysely<any>)
    .selectFrom(t.source)
    .select([t.onColumn, t.stateColumn])
    .where("id", "=", id)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  if (!row || row[t.stateColumn] !== t.waitlist.state) return null;
  const on = row[t.onColumn];
  if (typeof on !== "string" || !on) return [];
  return releaseHoldsStatements(t, on, ctx.now, { unlessWaiting: { except: id } });
}

/**
 * The statements that give back one waitlist hold on `on` (the oldest), if there is one: what a
 * promotion takes before it claims the waiter's place.
 */
export function takeHoldStatements(t: WaitlistTarget, on: string, now: string): CompiledQuery[] {
  const holds = `SELECT id FROM core_capacity_claim WHERE object_type = ? AND record_id = ? AND for_type = ? AND for_id = ? AND state = 'held'`;
  const params = [t.claims.object, on, WAITLIST_FOR, t.object.name];
  return [
    CompiledQuery.raw(
      `UPDATE core_capacity SET held = held - 1, updated_at = ? WHERE object_type = ? AND record_id = ? AND EXISTS (${holds})`,
      [now, t.claims.object, on, ...params],
    ),
    CompiledQuery.raw(
      `UPDATE core_capacity_claim SET state = 'released', released_at = ?, updated_at = ? WHERE id = (${holds} ORDER BY created_at, id LIMIT 1)`,
      [now, now, ...params],
    ),
  ];
}

/**
 * The statements that give back the waitlist's holds on `on`: those made at or before `before`
 * (the sweep's read), or all of them; only while nobody other than `except` waits, when given.
 * With `keepAsked`, one is kept for each waiter being asked about a place as the batch commits.
 */
export function releaseHoldsStatements(
  t: WaitlistTarget,
  on: string,
  now: string,
  options: { before?: string; unlessWaiting?: { except: string }; keepAsked?: boolean } = {},
): CompiledQuery[] {
  const held = [
    "c.object_type = ?",
    "c.record_id = ?",
    "c.for_type = ?",
    "c.for_id = ?",
    "c.state = 'held'",
    ...(options.before !== undefined ? ["c.created_at <= ?"] : []),
  ].join(" AND ");
  const heldParams = [
    t.claims.object,
    on,
    WAITLIST_FOR,
    t.object.name,
    ...(options.before !== undefined ? [options.before] : []),
  ];
  const keep = options.keepAsked === true && t.offers !== undefined;
  const where = keep
    ? `c.id IN (SELECT c.id FROM core_capacity_claim c WHERE ${held} ORDER BY c.created_at, c.id LIMIT greatest(0, (SELECT count(*) FROM core_capacity_claim c WHERE ${held}) - ${askedCountSql(t)}))`
    : held;
  const params = keep ? [...heldParams, ...heldParams, on, t.waitlist.state, now] : heldParams;
  const unless = options.unlessWaiting
    ? {
        sql: ` AND NOT ${waitersSql(t)}`,
        params: [on, t.waitlist.state, options.unlessWaiting.except],
      }
    : { sql: "", params: [] as string[] };
  return [
    CompiledQuery.raw(
      `UPDATE core_capacity SET held = held - (SELECT coalesce(sum(c.quantity), 0) FROM core_capacity_claim c WHERE ${where}), updated_at = ? WHERE object_type = ? AND record_id = ?${unless.sql}`,
      [...params, now, t.claims.object, on, ...unless.params],
    ),
    CompiledQuery.raw(
      `UPDATE core_capacity_claim SET state = 'released', released_at = ?, updated_at = ? WHERE id IN (SELECT c.id FROM core_capacity_claim c WHERE ${where})${unless.sql}`,
      [now, now, ...params, ...unless.params],
    ),
  ];
}

/**
 * The statements that give back a waitlist's holds on one record by names alone: for holds whose
 * claimant object no longer declares a waitlist (the sweep finds them; ADR 0520).
 */
export function releaseGroupStatements(
  claimed: string,
  on: string,
  claimant: string,
  now: string,
): CompiledQuery[] {
  const where =
    "c.object_type = ? AND c.record_id = ? AND c.for_type = ? AND c.for_id = ? AND c.state = 'held'";
  const params = [claimed, on, WAITLIST_FOR, claimant];
  return [
    CompiledQuery.raw(
      `UPDATE core_capacity SET held = held - (SELECT coalesce(sum(c.quantity), 0) FROM core_capacity_claim c WHERE ${where}), updated_at = ? WHERE object_type = ? AND record_id = ?`,
      [...params, now, claimed, on],
    ),
    CompiledQuery.raw(
      `UPDATE core_capacity_claim SET state = 'released', released_at = ?, updated_at = ? WHERE id IN (SELECT c.id FROM core_capacity_claim c WHERE ${where})`,
      [now, now, ...params],
    ),
  ];
}

/** The statements that give back every waitlist hold made for a claimant object (it is dropped). */
export function releaseAllWaitlistHoldsStatements(object: string, now: string): CompiledQuery[] {
  return [
    CompiledQuery.raw(
      "UPDATE core_capacity SET held = held - (SELECT coalesce(sum(c.quantity), 0) FROM core_capacity_claim c WHERE c.for_type = ? AND c.for_id = ? AND c.state = 'held' AND c.object_type = core_capacity.object_type AND c.record_id = core_capacity.record_id), updated_at = ? WHERE (object_type, record_id) IN (SELECT c.object_type, c.record_id FROM core_capacity_claim c WHERE c.for_type = ? AND c.for_id = ? AND c.state = 'held')",
      [WAITLIST_FOR, object, now, WAITLIST_FOR, object],
    ),
    CompiledQuery.raw(
      "UPDATE core_capacity_claim SET state = 'released', released_at = ?, updated_at = ? WHERE for_type = ? AND for_id = ? AND state = 'held'",
      [now, now, WAITLIST_FOR, object],
    ),
  ];
}

/**
 * The statements that take a free place on `on` into the waitlist's hands (staff offer it by hand,
 * ADR 2251). The counter refuses it when every place is taken or held.
 */
export function makeHoldStatements(
  t: WaitlistTarget,
  on: string,
  id: string,
  now: string,
): CompiledQuery[] {
  return [
    CompiledQuery.raw(
      "UPDATE core_capacity SET held = held + 1, updated_at = ? WHERE object_type = ? AND record_id = ?",
      [now, t.claims.object, on],
    ),
    CompiledQuery.raw(
      "INSERT INTO core_capacity_claim (id, object_type, record_id, pool_object_type, pool_record_id, quantity, state, for_type, for_id, created_at, updated_at) VALUES (?, ?, ?, NULL, NULL, 1, 'held', ?, ?, ?, ?)",
      [id, t.claims.object, on, WAITLIST_FOR, t.object.name, now, now],
    ),
  ];
}

/** How many wait on `on` now, not counting `except`. */
async function waitingOn(
  db: HandlerContext["db"],
  t: WaitlistTarget,
  on: string,
  except: string,
): Promise<number> {
  const { rows } = await db.executeQuery<{ n: number | string }>(
    CompiledQuery.raw(
      `SELECT count(*) AS n FROM ${ident(t.source)} w WHERE w.${ident(t.onColumn)} = ? AND w.${ident(t.stateColumn)} = ? AND w.id != ?`,
      [on, t.waitlist.state, except],
    ),
  );
  return Number(rows[0]?.n ?? 0);
}

/**
 * The most who may wait (ADR 2252), for a customer's own join: refused with the number from a
 * read, and counted again as the batch commits, so two joining at once never go past it.
 */
async function assertListRoom(
  ctx: HandlerContext,
  t: WaitlistTarget,
  id: string,
  on: string,
  after: Record<string, unknown>,
): Promise<void> {
  if (t.waitlist.most === undefined) return;
  const most = await windowNumber(pathReader(ctx, t.object, after), t.waitlist.most, Math.min);
  if (most === null || most < 1) return;
  const others = await waitingOn(ctx.db, t, on, id);
  if (others >= most) {
    throw new ConflictError(`The waitlist is full: ${most} already wait`, {
      rule: "waitlist",
      reason: "list_full",
      most,
    });
  }
  if (ctx.simulation) return;
  ctx.write(
    CompiledQuery.raw(
      `INSERT INTO core_limit_guard (object_type, record_id, rule, most, others) SELECT ?, ?, 'at_once', CAST(? AS bigint), count(*) FROM ${ident(t.source)} w WHERE w.${ident(t.onColumn)} = ? AND w.${ident(t.stateColumn)} = ? AND w.id != ?`,
      [t.object.name, id, Math.trunc(most), on, t.waitlist.state, id],
    ),
  );
}

/**
 * What the host sets on a waiter it moves in at `ctx.now`: when, and, where a late cancel is near
 * or has begun, until when they may still cancel for free (ADR 2253), never past the start.
 */
export async function movedInValues(
  ctx: HandlerContext,
  t: WaitlistTarget,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const set: Record<string, unknown> = {};
  if (t.waitlist.promotedAt) set[t.waitlist.promotedAt] = ctx.now;
  return { ...set, ...(await freeDropValues(ctx, t, values)) };
}

/**
 * Until when somebody who gets in from the waitlist at `ctx.now` may still cancel for free, where
 * that is longer than it is for everyone (ADR 2253); nothing otherwise.
 */
async function freeDropValues(
  ctx: HandlerContext,
  t: WaitlistTarget,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const drop = t.waitlist.drop;
  if (!drop) return {};
  // As the host: the choices may be on a record the caller cannot read (a class type).
  const org = orgReader(ctx.db);
  const reader = pathReader(org, t.object, values);
  const minutes = await windowNumber(reader, drop.minutes, Math.max);
  const late = await boundMoment(org, reader, drop.late);
  if (minutes === null || minutes <= 0 || late === null) return {};
  const { until } = t.waitlist;
  const starts = await reader.read(typeof until === "string" ? until : until.at);
  const start = typeof starts === "string" ? Date.parse(starts) : Number.NaN;
  const free = Date.parse(ctx.now) + minutes * 60_000;
  const capped = Number.isNaN(start) ? free : Math.min(free, start);
  return capped > late ? { [drop.until]: new Date(capped).toISOString() } : {};
}

/**
 * What the host adds to a waiter's own move into a free place: the same time to cancel for free
 * as one it moves in itself.
 */
export async function takenPlaceValues(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  by: string,
): Promise<Record<string, unknown>> {
  const t = by === "customer" ? waitlistOf(object) : undefined;
  const field = object.states?.field;
  if (!t || !field) return {};
  const taken = before[field] === t.waitlist.state && after[field] === t.waitlist.promote;
  return taken ? freeDropValues(ctx, t, after) : {};
}

/**
 * A join (a record made, or moved, into the waiting state, or a waiter pointed at another
 * record): refused before the cut-off has passed, and unless every place is held or taken. The
 * guard queued here fails the batch if a place came free before it commits (migration 0610).
 */
async function assertJoin(
  ctx: HandlerContext,
  t: WaitlistTarget,
  id: string,
  on: string,
  after: Record<string, unknown>,
  by: string,
): Promise<void> {
  if (!(await beforeCutoff(ctx, t, after))) {
    throw new ValidationError(
      `The waitlist has closed: nobody is moved in from it this close to the start`,
      { rule: "waitlist", reason: "closed", field: t.object.states?.field },
    );
  }
  const counter = await readCounter(ctx.db, t.claims.object, on);
  if (!counter) throw new ValidationError("A referenced record does not exist");
  if (counter.places === null || counter.held + counter.taken < counter.places) {
    throw new ConflictError("A place is free: claim it instead of waiting.", {
      rule: "waitlist",
      reason: "not_full",
    });
  }
  if (!ctx.simulation) ctx.write(guardStatement("full", t.claims.object, on, 0));
  if (by === "customer") await assertListRoom(ctx, t, id, on, after);
}

/** A join the host makes for someone (a repeat, ADR 2260), judged as their own would be. */
export async function assertWaiting(
  ctx: HandlerContext,
  object: ObjectDefinition,
  after: Record<string, unknown>,
): Promise<void> {
  const t = requireWaitlist(object.name);
  await assertJoin(ctx, t, "", String(after[t.claims.on] ?? ""), after, "customer");
}

/** The kind of place a state holds: held, confirmed, or none (never one that holds no place). */
function placeKind(
  claims: ClaimsDefinition,
  field: string,
  values: Record<string, unknown>,
): "held" | "confirmed" | null {
  const state = values[field];
  if (typeof state !== "string") return null;
  if (claims.unless && values[claims.unless.field] === true) return null;
  if (claims.held.includes(state)) return "held";
  if (claims.confirmed.includes(state)) return "confirmed";
  return null;
}

/**
 * What a claimant's move from `before` (null on create) to `after` does to its waitlist, before
 * its own claim statements are queued (`phase: "before"`: a promotion's hold given back first) or
 * after them (`phase: "after"`: a place handed on, the last waiter's holds given back).
 */
export async function waitlistMove(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: string,
  phase: "before" | "after",
): Promise<void> {
  const t = waitlistOf(object);
  const field = object.states?.field;
  if (!t || !field) return;
  const waiting = t.waitlist.state;
  const was = before === null ? null : before[field];
  const is = after[field];
  const onBefore = before === null ? null : before[t.claims.on];
  const onAfter = after[t.claims.on];
  if (phase === "before") {
    // A promotion: the waiter's place is the waitlist's hold, given back here and claimed next.
    // Only the host's promotion takes the waitlist's hold; a waiter moving themselves in (a free
    // place after the cut-off, say) claims a free place like anyone, never one owed to the queue.
    // Nobody moves into a class that is closed (cancelled, or marked done early): the same
    // flags that close it to a create (`states.create.closed`) close it to a waiter's move in,
    // the host's promotion included (ADR 0520).
    if (was === waiting && is === t.waitlist.promote) {
      const closed = object.states?.create?.closed;
      // A class cancelled between these reads and the commit fails the promotion (ADR 0550):
      // its moves are counted before its flag is read.
      const unmoved = closed ? await unmovedGuards(ctx, object, after, closed) : null;
      if (closed && (await staffOnlySet(pathReader(ctx, object, after), closed))) {
        throw new ValidationError(`${object.label} cannot move in now: what it is for is closed`, {
          rule: "state_closed",
          field,
        });
      }
      unmoved?.queue();
    }
    if (was === waiting && is === t.waitlist.promote && by === "host") {
      if (typeof onAfter === "string" && onAfter) {
        ctx.write(...takeHoldStatements(t, onAfter, ctx.now));
        // The approval queue's dry run discards those statements: count the hold's return, so
        // the claim that follows is judged as the real batch would judge it (finding 1, ADR 0520).
        if (ctx.simulation && (await holdsOn(ctx.db, t, onAfter)) > 0) {
          creditSimulatedClaim(ctx, t.claims.object, onAfter, 1);
        }
      }
    }
    return;
  }
  // A join: the class must be full, before the cut-off. (A waiter cannot be pointed at another
  // record at all: assertClaimRelationKept refuses it.)
  if (is === waiting && by !== "host" && was !== waiting) {
    if (typeof onAfter !== "string" || !onAfter) {
      const label = object.fields.find((f) => f.name === t.claims.on)?.label ?? t.claims.on;
      throw new ValidationError(`${object.label} needs ${label} to wait for a place`, {
        field: t.claims.on,
        rule: "waitlist",
      });
    }
    await assertJoin(ctx, t, id, onAfter, after, by);
  }
  // A waiter leaving (anything but promotion): with nobody else waiting, the holds go back.
  if (was === waiting && is !== waiting && is !== t.waitlist.promote) {
    if (typeof onBefore === "string" && onBefore) {
      ctx.write(...releaseHoldsStatements(t, onBefore, ctx.now, { unlessWaiting: { except: id } }));
    }
  }
  // A place given back before the cut-off goes to the waitlist when anyone waits.
  const from = before === null ? null : placeKind(t.claims, field, before);
  const to = placeKind(t.claims, field, after);
  if (from !== null && to === null && typeof onBefore === "string" && onBefore) {
    // Only a record that holds a place gives one back: an erased Person's booking, kept in its
    // state holding nothing, hands nothing on. The SQL is keyed to these claims being released.
    const claims = await liveClaimIds(ctx.db, object.name, id);
    if (claims.length && (await beforeCutoff(ctx, t, before ?? after))) {
      ctx.write(...handOnStatements(t, onBefore, id, claims, newId("capacityClaim"), ctx.now));
    }
  }
}

/** A waiter's place in the queue (1 is next) and how many wait, or null if it is not waiting. */
export async function waitlistPosition(
  db: HandlerContext["db"],
  t: WaitlistTarget,
  id: string,
): Promise<{ position: number; waiting: number } | null> {
  const [on, state, order] = [ident(t.onColumn), ident(t.stateColumn), orderSql(t)];
  const { rows } = await db.executeQuery<{ position: number | string; waiting: number | string }>(
    CompiledQuery.raw(
      `SELECT position, waiting FROM (SELECT w.id, row_number() OVER (ORDER BY ${order}, w.id) AS position, count(*) OVER () AS waiting FROM ${ident(t.source)} w WHERE w.${state} = ? AND w.${on} = (SELECT m.${on} FROM ${ident(t.source)} m WHERE m.id = ? AND m.${state} = ?)) q WHERE q.id = ?`,
      [t.waitlist.state, id, t.waitlist.state, id],
    ),
  );
  const row = rows[0];
  return row ? { position: Number(row.position), waiting: Number(row.waiting) } : null;
}

/**
 * The waiters on `on`, first first (by the order kept, else when each was made), leaving out those
 * asked about a place who have not answered. With `untriedSince` (the newest hold's time) and a declared
 * `passedOverAt`, only those not passed over since then: a waiter passed over since the latest
 * place was handed on is not tried again this round, so the sweep moves down a long queue across
 * ticks instead of giving the place away after the first page; a waiter passed over before it is
 * tried again for it (ADR 0520).
 */
export async function waitersOn(
  db: HandlerContext["db"],
  t: WaitlistTarget,
  on: string,
  limit: number,
  untriedSince?: string,
): Promise<string[]> {
  const column = t.passedOverColumn;
  const untried = untriedSince !== undefined && column !== undefined;
  // Asked and not answered: theirs to answer, or for the sweep to note as run out, first.
  const open = t.offers
    ? ` AND (w.${ident(t.offers.answerBy)} IS NULL OR w.${ident(t.offers.answer)} IS NOT NULL)`
    : "";
  const { rows } = await db.executeQuery<{ id: string }>(
    CompiledQuery.raw(
      `SELECT w.id FROM ${ident(t.source)} w WHERE w.${ident(t.onColumn)} = ? AND w.${ident(t.stateColumn)} = ?${open}${untried ? ` AND (w.${ident(column)} IS NULL OR w.${ident(column)} < ?)` : ""} ORDER BY ${orderSql(t)}, w.id LIMIT ?`,
      [on, t.waitlist.state, ...(untried ? [untriedSince] : []), limit],
    ),
  );
  return rows.map((r) => String(r.id));
}

/** How many waiters on `on` are being asked about a place now. */
export async function askedOn(
  db: HandlerContext["db"],
  t: WaitlistTarget,
  on: string,
  now: string,
): Promise<number> {
  if (!t.offers) return 0;
  const { rows } = await db.executeQuery<{ n: number | string }>(
    CompiledQuery.raw(`SELECT ${askedCountSql(t)} AS n`, [on, t.waitlist.state, now]),
  );
  return Number(rows[0]?.n ?? 0);
}
