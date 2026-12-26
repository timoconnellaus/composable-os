// A waitlist's places offered instead of given (stage 165, ADRs 2250 and 2251). A business chooses,
// for itself and for a kind of class, what happens to a place that comes free before the cut-off:
//
//   next   the host moves the first waiter in (capacity/waitlist.ts, ADR 0520)
//   ask    the first waiter is asked, and has until `answerBy` to say yes
//   all    nobody is kept a place: everyone waiting is told, the first to take it has it
//
// Somebody asked is still a waiter: they hold and spend nothing. What keeps the place for them is
// the waitlist's own hold, made in the batch that gave the place back. So the rule to keep is one
// count: never more people being asked than places held. `askGuard` holds it as the batch commits,
// and what gives holds back leaves one for each person being asked.
//
// Two answers at once, or an answer and the clock, are settled by `answerGuard`: an ask is answered
// once, by whichever commits first. A yes then claims its place as a promotion does.
import type { WaitlistWay } from "@composable-os/sdk";
import { WAITLIST_WAYS } from "@composable-os/sdk";
import { CompiledQuery } from "kysely";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { type PathReader, pathReader, windowNumber } from "../records/windows.ts";
import { isTimezone, loadGeneralSettings } from "../settings.ts";
import { localParts } from "../time/local.ts";
import { orgReader } from "../visibility/index.ts";
import { readCounter } from "./records.ts";
import {
  askedOn,
  askedSql,
  holdsOn,
  ident,
  orderSql,
  WAITLIST_FOR,
  type WaitlistTarget,
  waitlistOf,
} from "./waitlist.ts";

/** How long somebody asked has where neither the kind of class nor the business says. */
const ANSWER_MINUTES = 60;

/** What a business chose for the waitlist of one record (a class). */
export interface OfferRules {
  way: WaitlistWay;
  /** Whether nobody is asked or told now. */
  quiet: boolean;
}

/** Whether a local minute of the day is within hours that may run past midnight. */
export function withinHours(minute: number, from: number, until: number): boolean {
  if (from === until) return false;
  return from < until ? minute >= from && minute < until : minute >= from || minute < until;
}

const minuteOf = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : Number.NaN;
  return Number.isFinite(n) && n >= 0 && n < 1440 ? Math.trunc(n) : null;
};

/** Whether `now` is in the business's quiet hours, by the record's own clock. */
async function quietNow(
  db: HandlerContext["db"],
  reader: PathReader,
  t: WaitlistTarget,
  now: string,
): Promise<boolean> {
  const quiet = t.waitlist.offers?.quiet;
  if (!quiet) return false;
  const [from, until] = [
    minuteOf(await reader.setting(quiet.from)),
    minuteOf(await reader.setting(quiet.until)),
  ];
  if (from === null || until === null) return false;
  const own = quiet.zone ? await reader.read(quiet.zone) : null;
  const zone =
    typeof own === "string" && isTimezone(own) ? own : (await loadGeneralSettings(db)).timezone;
  const local = localParts(now, zone);
  return withinHours(local.hour * 60 + local.minute, from, until);
}

/** What a business chose to happen to a place that comes free on what `reader` reads. */
export async function waitlistWay(reader: PathReader, t: WaitlistTarget): Promise<WaitlistWay> {
  const way = t.waitlist.offers?.way;
  if (!way) return "next";
  const own = way.field ? await reader.read(way.field) : null;
  const chosen = typeof own === "string" && own ? own : await reader.setting(way.setting);
  return WAITLIST_WAYS.find((one) => one === chosen) ?? "next";
}

/** The way a business chose for the record claimed on, and whether it is a quiet hour there. */
export async function offerRules(
  db: HandlerContext["db"],
  t: WaitlistTarget,
  on: string,
  now: string,
): Promise<OfferRules> {
  const offers = t.waitlist.offers;
  if (!offers) return { way: "next", quiet: false };
  const reader = pathReader(orgReader(db), t.object, { [t.claims.on]: on });
  return {
    way: await waitlistWay(reader, t),
    quiet: await quietNow(db, reader, t, now),
  };
}

/** Until when somebody asked now may say yes: their minutes, or the cut-off when it is sooner. */
export async function answerByOf(
  ctx: HandlerContext,
  t: WaitlistTarget,
  values: Record<string, unknown>,
  cutoff: number,
): Promise<string> {
  const minutes = await windowNumber(
    pathReader(ctx, t.object, values),
    t.waitlist.offers?.minutes,
    Math.max,
  );
  const until = Date.parse(ctx.now) + (minutes && minutes > 0 ? minutes : ANSWER_MINUTES) * 60_000;
  return new Date(Math.min(until, cutoff)).toISOString();
}

/** A guard that can never hold, queued only when `unless` does not: the batch fails, a conflict. */
const failUnless = (object: string, id: string, unless: string, params: unknown[]) =>
  CompiledQuery.raw(
    `INSERT INTO core_write_guard (kind, object_type, record_id, expected) SELECT 'unmoved', CAST(? AS text), CAST(? AS text), -1 WHERE NOT (${unless})`,
    [object, id, ...params],
  );

/** At commit, the waitlist holds a place on `on` for `id` beside everyone else being asked. */
export function askGuard(t: WaitlistTarget, on: string, id: string, now: string): CompiledQuery {
  return failUnless(
    t.object.name,
    id,
    `(SELECT count(*) FROM core_capacity_claim c WHERE c.object_type = ? AND c.record_id = ? AND c.for_type = ? AND c.for_id = ? AND c.state = 'held') > (SELECT count(*) FROM ${ident(t.source)} w WHERE w.${ident(t.onColumn)} = ? AND w.${ident(t.stateColumn)} = ? AND w.id != ? AND ${askedSql(t)})`,
    [t.claims.object, on, WAITLIST_FOR, t.object.name, on, t.waitlist.state, id, now],
  );
}

/** At commit, `id` is still asked, with the same time to answer, and has not answered. */
export function answerGuard(t: WaitlistTarget, id: string, answerBy: string): CompiledQuery {
  const { answerBy: by, answer } = t.offers as NonNullable<WaitlistTarget["offers"]>;
  return failUnless(
    t.object.name,
    id,
    `EXISTS (SELECT 1 FROM ${ident(t.source)} w WHERE w.id = ? AND w.${ident(t.stateColumn)} = ? AND w.${ident(answer)} IS NULL AND w.${ident(by)} = CAST(? AS timestamptz))`,
    [id, t.waitlist.state, answerBy],
  );
}

/** Every waitlist whose places may be offered. */
export function offeringWaitlists(): WaitlistTarget[] {
  return listObjects()
    .map(waitlistOf)
    .filter((t): t is WaitlistTarget => t?.offers !== undefined);
}

/** The waiters whose time to say yes ran out, longest ago first. */
export async function unansweredAsks(
  db: HandlerContext["db"],
  t: WaitlistTarget,
  now: string,
  limit: number,
): Promise<{ id: string; on: string }[]> {
  const { answerBy, answer } = t.offers as NonNullable<WaitlistTarget["offers"]>;
  const { rows } = await db.executeQuery<{ id: string; on_id: string }>(
    CompiledQuery.raw(
      `SELECT w.id, w.${ident(t.onColumn)} AS on_id FROM ${ident(t.source)} w WHERE w.${ident(t.stateColumn)} = ? AND w.${ident(answer)} IS NULL AND w.${ident(answerBy)} <= CAST(? AS timestamptz) ORDER BY w.${ident(answerBy)}, w.id LIMIT ?`,
      [t.waitlist.state, now, limit],
    ),
  );
  return rows.map((r) => ({ id: r.id, on: r.on_id }));
}

/** Somebody to tell that a place is open to anyone: a waiter, or one who only asked to be told. */
export interface ToTell {
  object: string;
  id: string;
  on: string;
  kind: "waiting" | "watching";
}

interface WatchTable {
  object: ObjectDefinition;
  on: string;
  person: string;
  active: string;
  toldAt: string;
}

function watchOf(t: WaitlistTarget): WatchTable | null {
  const watch = t.waitlist.offers?.watch;
  const object = watch ? getObject(watch.object) : undefined;
  if (!watch || !object) return null;
  const column = (name: string) => object.fields.find((f) => f.name === name)?.column;
  const [on, person, active, toldAt] = [
    column(watch.on),
    column(watch.person),
    column(watch.active),
    column(watch.toldAt),
  ];
  return on && person && active && toldAt ? { object, on, person, active, toldAt } : null;
}

/**
 * Who has not been told of a place that is free now on a record that has not started, soonest
 * start first. Somebody told once is told again only when another place came free since: a claim
 * on the record was given back after they were told. Whoever last answered no is not told (they
 * are asked about the next place, where the business asks), nor is anyone with a place already.
 */
export async function untold(
  db: HandlerContext["db"],
  t: WaitlistTarget,
  now: string,
  limit: number,
): Promise<ToTell[]> {
  const { until } = t.waitlist;
  const at = (typeof until === "string" ? until : until.at).split(".")[1];
  const claimed = getObject(t.claims.object);
  const starts = claimed?.fields.find((f) => f.name === at)?.column;
  if (!claimed || !starts || !t.offers) return [];
  const free = (on: string) =>
    `JOIN ${ident(claimed.source)} k ON k.id = ${on} AND k.${ident(starts)} > CAST(? AS timestamptz) JOIN core_capacity c ON c.object_type = ? AND c.record_id = k.id AND (c.places IS NULL OR c.held + c.taken < c.places)`;
  const since = (told: string) =>
    `(${told} IS NULL OR ${told} < (SELECT max(r.released_at) FROM core_capacity_claim r WHERE r.object_type = c.object_type AND r.record_id = c.record_id AND r.state = 'released'))`;
  const parts = [
    `SELECT 'waiting' AS kind, w.id, k.id AS on_id, k.${ident(starts)} AS starts, ${orderSql(t)} AS turn FROM ${ident(t.source)} w ${free(`w.${ident(t.onColumn)}`)} WHERE w.${ident(t.stateColumn)} = ? AND ${since(`w.${ident(t.offers.toldAt)}`)} AND coalesce(w.${ident(t.offers.answer)}, '') != 'no'`,
  ];
  const params: unknown[] = [now, t.claims.object, t.waitlist.state];
  const watch = watchOf(t);
  const personField = t.object.customer?.field;
  const person = t.object.fields.find((f) => f.name === personField)?.column;
  if (watch && person) {
    const taking = [t.waitlist.state, ...t.claims.held, ...t.claims.confirmed];
    parts.push(
      `SELECT 'watching' AS kind, b.id, k.id AS on_id, k.${ident(starts)} AS starts, b.created_at AS turn FROM ${ident(watch.object.source)} b ${free(`b.${ident(watch.on)}`)} WHERE b.${ident(watch.active)} AND ${since(`b.${ident(watch.toldAt)}`)} AND NOT EXISTS (SELECT 1 FROM ${ident(t.source)} w WHERE w.${ident(t.onColumn)} = k.id AND w.${ident(person)} = b.${ident(watch.person)} AND w.${ident(t.stateColumn)} IN (${taking.map(() => "?").join(", ")}))`,
    );
    params.push(now, t.claims.object, ...taking);
  }
  const { rows } = await db.executeQuery<{ kind: ToTell["kind"]; id: string; on_id: string }>(
    CompiledQuery.raw(
      `SELECT kind, id, on_id FROM (${parts.join(" UNION ALL ")}) q ORDER BY starts, on_id, turn, id LIMIT ?`,
      [...params, limit],
    ),
  );
  return rows.map((r) => ({
    object: r.kind === "waiting" ? t.object.name : (watch as WatchTable).object.name,
    id: r.id,
    on: r.on_id,
    kind: r.kind,
  }));
}

/** The waitlist whose places `object`'s records only want to be told of, with its own fields. */
export function watchedWaitlist(object: string): WaitlistTarget | undefined {
  return offeringWaitlists().find((t) => t.waitlist.offers?.watch?.object === object);
}

/** A moment one second before the first waiter's on `on`, to put somebody ahead of them. */
export async function beforeFirst(
  db: HandlerContext["db"],
  t: WaitlistTarget,
  on: string,
): Promise<{ id: string; at: string } | null> {
  const { rows } = await db.executeQuery<{ id: string; turn: number | string }>(
    CompiledQuery.raw(
      `SELECT w.id, extract(epoch FROM ${orderSql(t)}) AS turn FROM ${ident(t.source)} w WHERE w.${ident(t.onColumn)} = ? AND w.${ident(t.stateColumn)} = ? ORDER BY ${orderSql(t)}, w.id LIMIT 1`,
      [on, t.waitlist.state],
    ),
  );
  const first = rows[0];
  return first
    ? { id: first.id, at: new Date((Number(first.turn) - 1) * 1000).toISOString() }
    : null;
}

/**
 * What a place offered by hand could be on `on` now: one the waitlist holds that nobody is being
 * asked about (`spare`), or one free to anyone (`free`).
 */
export async function heldForNobody(
  db: HandlerContext["db"],
  t: WaitlistTarget,
  on: string,
  now: string,
): Promise<{ spare: boolean; free: boolean }> {
  const [holds, asked, counter] = await Promise.all([
    holdsOn(db, t, on),
    askedOn(db, t, on, now),
    readCounter(db, t.claims.object, on),
  ]);
  return {
    spare: holds > asked,
    free:
      counter !== undefined &&
      (counter.places === null || counter.held + counter.taken < counter.places),
  };
}
