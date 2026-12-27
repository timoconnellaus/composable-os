// Free times and the customer's check (stage 49 step 4, ADRs 0762 and 0763): the start times at
// which a shift that is booked (`staffed.open`, an appointment) can be made now, worked out at
// read time and never stored, so nothing goes stale.
//
// A start time is free for a provider when their open hours (for the kind) cover the whole shift,
// they are not away over it, its claim with the kind's margins overlaps none of theirs, an allowed
// room is free (the first, in the kind's order), no closure covers its dates, the client has no
// live shift of the object overlapping it and, for a customer or the public, it is inside the
// create rules' window. Worked in the location's zone (else the organisation's) by wall clock: start times sit on the
// kind's step counted from local midnight, across a clock change and overnight hours. Only
// qualified providers are read. The answer says which times are free and for whom, never why
// one is not.
//
// Bounded: at most 31 days and 20 providers a call, in a fixed number of reads however many
// times, claims or hours there are (a statement count holds it, staffing-free.test.ts).
// The database still decides a race: the claims' triggers refuse whichever batch commits second.
import { flag, jsonList } from "@composable-os/db";
import { CompiledQuery, type Kysely, sql } from "kysely";
import { sortedJson } from "../ai/sorted-json.ts";
import { keptByMove } from "../allowance/moved.ts";
import { spenderOf } from "../allowance/records.ts";
import { addDaysToDate } from "../automations/cron.ts";
import { ConflictError, NotFoundError, ValidationError } from "../errors.ts";
import { fieldStorage, objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type {
  ObjectDefinition,
  OccupiesDefinition,
  StaffedOpenDefinition,
} from "../fields/types.ts";
import { closureAt, closureAtColumn, shuts } from "../locations/closures.ts";
import { loadLocation, locationOfRecord } from "../locations/index.ts";
import type { HandlerContext } from "../operation.ts";
import type { Mover } from "../records/transitions.ts";
import { pathReader, staffOnlySet, windowJudge } from "../records/windows.ts";
import type { MarkSource } from "../routine-mail/marks.ts";
import { loadGeneralSettings } from "../settings.ts";
import { instantSeconds, localParts, wallClockOf, wallClockToInstant } from "../time/local.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import { certificateBook, certificatesBlock, gapsOn, shiftDates } from "./certificates.ts";
import { type KindRef, openRanges, type Range, WEEKDAYS } from "./hours.ts";
import { queuedClaims } from "./index.ts";
import { kindObjectOf } from "./kinds.ts";
import { epochSeconds, literal } from "./sql.ts";

// biome-ignore lint/suspicious/noExplicitAny: x_* tables are not in CoreDatabase; names come from the registry.
type AnyDb = Kysely<any>;

/** The longest range one call reads: 31 days of start times. */
export const FREE_MAX_DAYS = 31;
/** The most providers one call reads. */
export const FREE_MAX_PROVIDERS = 20;
/** Minutes between start times when the kind gives none. */
export const DEFAULT_STEP_MINUTES = 30;

/** Someone who gives the kind of work: the shift's person value (a coach profile) and account. */
export interface Provider {
  who: string;
  account: string;
}

/** A free start time: the shift's own time, who is free then, and the rooms free for it. */
export interface FreeTime {
  starts: number;
  ends: number;
  providers: Provider[];
  /** The allowed rooms free then, in the kind's order; empty when the kind needs none. */
  rooms: string[];
}

export interface FreeQuery {
  object: ObjectDefinition;
  kind: string;
  /** One of the kind's own lengths (`open.length.choice`, ADR 2120); left out, the kind's length. */
  length?: string | null | undefined;
  /** How long it lasts, in seconds, whatever the kind says: a booking being moved keeps its own. */
  seconds?: number | null | undefined;
  /** Start times from `from` (inclusive) to `to` (exclusive), unix seconds. */
  from: number;
  to: number;
  /** Only these providers (the shift's person values); left out, every qualified one. */
  providers?: readonly string[] | undefined;
  /** The client: their own live shifts of the object are not free for them. */
  client?: string | null | undefined;
  /** A record of the object being moved: its own claims do not count against it. */
  exclude?: string | null | undefined;
  /** At one location (ADR 2285): its rooms, its closures, and hours kept for it or for anywhere. */
  location?: string | null | undefined;
  /** Judge the object's create rules (window, staff-only flag) as a customer's create is. */
  customerRules: boolean;
  /** Only the start time `from`, on the grid of start times or off it. */
  exact?: boolean | undefined;
  /** As if nobody were away, or the business never closed: how `whyNotFree` finds the reason. */
  ignoring?: { away?: boolean; closed?: boolean } | undefined;
}

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const key = (object: string, id: string) => `${object}\u0000${id}`;
/** Minutes as the claim's triggers read them: a whole number from 0 to 1,440, as seconds. */
const marginSecondsOf = (value: unknown) => {
  const n = Math.trunc(Number(value ?? 0));
  return Number.isFinite(n) ? Math.max(0, Math.min(1440, n)) * 60 : 0;
};
const ids = (value: unknown): string[] => {
  let list = value;
  if (typeof value === "string") {
    try {
      list = JSON.parse(value);
    } catch {
      list = [value];
    }
  }
  return Array.isArray(list) ? [...new Set(list.filter((v): v is string => !!text(v)))] : [];
};

/**
 * Open intervals of start times that are not free, sorted and merged so a lookup is a binary
 * search. A start `s` is blocked by (l, r) when l < s < r.
 */
export function merged(intervals: Range[]): Range[] {
  const sorted = intervals.filter((i) => i.ends > i.starts).sort((a, b) => a.starts - b.starts);
  const out: Range[] = [];
  for (const i of sorted) {
    const last = out[out.length - 1];
    if (last && i.starts < last.ends) last.ends = Math.max(last.ends, i.ends);
    else out.push({ ...i });
  }
  return out;
}

/** Whether `s` lies inside one of the merged open intervals. */
export function blocked(list: readonly Range[], s: number): boolean {
  let lo = 0;
  let hi = list.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if ((list[mid] as Range).starts < s) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found >= 0 && s < (list[found] as Range).ends;
}

/** Whether the merged open-hours ranges hold the whole of `s`..`s + length`. */
export function covered(ranges: readonly Range[], s: number, length: number): boolean {
  let lo = 0;
  let hi = ranges.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if ((ranges[mid] as Range).starts <= s) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found >= 0 && s + length <= (ranges[found] as Range).ends;
}

/** A field's column on an object, from the registry. */
const columnOf = (object: ObjectDefinition | undefined, field: string | undefined) =>
  field ? object?.fields.find((f) => f.name === field)?.column : undefined;
/** Every claim on a room, whole or by the place (ADR 2180): a shift needs the whole of it. */
const ROOM_TIME = sql`(SELECT object_type, record_id, thing_object, thing_record, starts, ends
  FROM core_thing_time UNION ALL SELECT object_type, record_id, thing_object, thing_record, starts,
  ends FROM core_thing_share)`;
/** The room's `only` flags, read as `only0`, `only1`; and whether one of them is on. */
const onlyColumns = (thing: ObjectDefinition | undefined, occupies: OccupiesDefinition) =>
  (occupies.only ?? []).flatMap((f, i) => {
    const column = columnOf(thing, f);
    return column ? [`${column} as only${i}`] : [];
  });
const isClaimed = (occupies: OccupiesDefinition, row: Record<string, unknown>) =>
  !occupies.only || occupies.only.some((_, i) => flag(row[`only${i}`]));
/** The kind's field a `kind.field` path names. */
const kindLocal = (path: { field: string } | undefined) => path?.field.split(".")[1];

/** What a kind record says about its shifts: length, step, rooms and margins, in seconds. */
interface KindFacts {
  length: number;
  step: number;
  rooms: string[] | null;
  claimBefore: number;
  claimAfter: number;
  roomBefore: number;
  roomAfter: number;
}

/**
 * The minutes of one of a kind's own lengths (ADR 2120), read org-wide; refused as not found when
 * there is none of that id, or it is another kind's.
 */
async function chosenMinutes(
  ctx: HandlerContext,
  object: ObjectDefinition,
  open: StaffedOpenDefinition,
  kind: string,
  choice: string,
): Promise<number> {
  const spec = open.length.choice;
  const to = spec ? object.fields.find((f) => f.name === spec.by)?.options?.to : undefined;
  const lengths = to ? getObject(to) : undefined;
  const minutes = columnOf(lengths, spec?.field);
  const of = columnOf(lengths, spec?.of);
  const row =
    lengths && minutes && of
      ? ((await (ctx.db as AnyDb)
          .selectFrom(visibleSource(orgReader(ctx.db), lengths))
          .select([`${minutes} as minutes`])
          .where("id", "=", choice)
          .where(of, "=", kind)
          .executeTakeFirst()) as { minutes: unknown } | undefined)
      : undefined;
  if (!row) throw new NotFoundError(to ?? object.name, choice);
  return Number(row.minutes);
}

/** How long a shift lasts, in seconds, from its own times; null when it has none. */
export function lastsOf(
  object: ObjectDefinition,
  values: Record<string, unknown> | null,
): number | null {
  const def = object.staffed;
  const starts = def && values ? instantSeconds(values[def.starts]) : null;
  const ends = def && values ? instantSeconds(values[def.ends]) : null;
  return starts !== null && ends !== null && ends > starts ? ends - starts : null;
}

/**
 * Refuses a new shift naming a length that is not its kind's (`open.length.choice`, ADR 2120), for
 * every writer: how long it lasts, what it costs and how many uses it spends are read from it.
 */
export async function assertLengthOfKind(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<void> {
  const def = object.staffed;
  const by = def?.open?.length.choice?.by;
  const choice = by ? text(values[by]) : null;
  if (!def?.open || !choice) return;
  await chosenMinutes(ctx, object, def.open, text(values[def.kind]) ?? "", choice);
}

/** The kind record's facts, read once, org-wide (the caller's reach to it is the operation's). */
async function kindFacts(
  ctx: HandlerContext,
  object: ObjectDefinition,
  open: StaffedOpenDefinition,
  kind: string,
  choice?: string | null,
): Promise<KindFacts | null> {
  const def = object.staffed;
  const kindName = kindObjectOf(object);
  const target = kindName ? getObject(kindName) : undefined;
  if (!def || !target) return null;
  const wanted: Record<string, string | undefined> = {
    length: kindLocal(open.length),
    step: kindLocal(open.step),
    rooms: kindLocal(open.rooms),
    claimBefore: kindLocal(def.claimBefore),
    claimAfter: kindLocal(def.claimAfter),
    // The room's margins, when read through the kind (a service's buffer).
    roomBefore:
      object.occupies?.before?.via === def.kind ? object.occupies.before.field : undefined,
    roomAfter: object.occupies?.after?.via === def.kind ? object.occupies.after.field : undefined,
  };
  const selected = Object.entries(wanted).flatMap(([as, field]) => {
    // A list (the rooms) is a JSON column the registry reads through `related`.
    const column = columnOf(target, field) ?? (field && fieldStorage(target.name, field)?.column);
    return column ? [`${column} as ${as}`] : [];
  });
  const row = (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(orgReader(ctx.db), target))
    .select(["id", ...selected])
    .where("id", "=", kind)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  if (!row) return null;
  const minutes = choice
    ? await chosenMinutes(ctx, object, open, kind, choice)
    : Number(row.length);
  const step = Math.trunc(Number(row.step));
  return {
    length: Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes * 60) : 0,
    step: (Number.isFinite(step) && step >= 5 && step <= 1440 ? step : DEFAULT_STEP_MINUTES) * 60,
    rooms: open.rooms ? ids(row.rooms) : null,
    claimBefore: marginSecondsOf(row.claimBefore),
    claimAfter: marginSecondsOf(row.claimAfter),
    roomBefore: marginSecondsOf(row.roomBefore),
    roomAfter: marginSecondsOf(row.roomAfter),
  };
}

/** The qualified providers of a kind, at most 20, in order of their person value. */
async function providersOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  kindObject: string,
  kind: string,
  only: readonly string[] | undefined,
): Promise<Provider[]> {
  const def = object.staffed;
  if (!def || (only && !only.length)) return [];
  const filter = only ? [...new Set(only)].slice(0, FREE_MAX_PROVIDERS) : null;
  let rows: { who: string; account: string }[];
  if (def.who.account) {
    const holder = def.who.object ? getObject(def.who.object) : undefined;
    const table = holder ? objectTableOf(holder.name) : undefined;
    const column = columnOf(holder, def.who.account);
    if (!table || !column) return [];
    rows = (
      await sql<{ who: string; account: string }>`
        SELECT h.id AS who, h.${sql.ref(column)} AS account FROM ${sql.table(table)} h
        JOIN core_staff_qualification q ON q.account_id = h.${sql.ref(column)}
          AND q.kind_object = ${kindObject} AND q.kind_record = ${kind}
        JOIN core_user u ON u.id = h.${sql.ref(column)} AND u.deactivated_at IS NULL
        WHERE h.deleted_at IS NULL
          ${filter ? sql`AND h.id IN ${jsonList(filter)}` : sql``}
        ORDER BY h.id LIMIT ${FREE_MAX_PROVIDERS}`.execute(ctx.db)
    ).rows;
  } else {
    rows = (
      await sql<{ who: string; account: string }>`
        SELECT q.account_id AS who, q.account_id AS account FROM core_staff_qualification q
        JOIN core_user u ON u.id = q.account_id AND u.deactivated_at IS NULL
        WHERE q.kind_object = ${kindObject} AND q.kind_record = ${kind}
          ${filter ? sql`AND q.account_id IN ${jsonList(filter)}` : sql``}
        ORDER BY q.account_id LIMIT ${FREE_MAX_PROVIDERS}`.execute(ctx.db)
    ).rows;
  }
  // One profile per account: two profiles of one person are one person's time.
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.account) && seen.add(r.account));
}

/**
 * Whose word a booked shift's times are when no person of the business wrote them (ADR 0590, as
 * amended for stage 152): its end is its start and the kind's length, and a customer's start is one
 * the host offered for that length (`assertOnFreeTime` refuses any other). Both stand as the length
 * does, so a confirmation that names them is routine. One moved from another lasts as long as that
 * one, and stands as its end does. An end that is neither is whoever wrote it's.
 */
export async function openShiftSources(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
  by: Mover,
): Promise<Record<string, MarkSource[]>> {
  const def = object.staffed;
  const open = def?.open;
  const kindObject = kindObjectOf(object);
  const kind = def ? text(values[def.kind]) : null;
  if (!def || !open || !kindObject || !kind) return {};
  const spec = open.length.choice;
  const choice = spec ? text(values[spec.by]) : null;
  const facts = await kindFacts(ctx, object, open, kind, choice);
  const starts = instantSeconds(values[def.starts]);
  const ends = instantSeconds(values[def.ends]);
  if (!facts || starts === null || ends === null) return {};
  const of = (source: MarkSource) => ({
    [def.ends]: [source],
    ...(by === "customer" && open.customer ? { [def.starts]: [source] } : {}),
  });
  if (ends - starts !== facts.length) {
    const kept = await keptByMove(ctx, object, values);
    const from = text(values[spenderOf(object)?.movedFrom?.field ?? ""]);
    if (!kept || !from || lastsOf(object, kept) !== ends - starts) return {};
    return of({ object: object.name, id: from, field: def.ends, value: kept[def.ends] });
  }
  const lengths = spec ? object.fields.find((f) => f.name === spec.by)?.options?.to : undefined;
  const value = facts.length / 60;
  const source: MarkSource =
    spec && choice && lengths
      ? { object: lengths, id: choice, field: spec.field, value }
      : { object: kindObject, id: kind, field: kindLocal(open.length) ?? "", value };
  return of(source);
}

/** The org's local midnight starting `date`, unix seconds. */
const midnight = (date: string, zone: string) =>
  wallClockToInstant(wallClockOf(date, 0), zone) / 1000;

/**
 * The start times on the step, from `from` to `to`, by the org's wall clock: each a whole number
 * of steps after its local midnight, so a clock change keeps 09:00 and 09:30 where they are.
 */
export function grid(from: number, to: number, step: number, zone: string): number[] {
  const out: number[] = [];
  const align = (t: number) => {
    const parts = localParts(t * 1000, zone);
    const into = (parts.minuteOfDay * 60 + parts.second) % step;
    return into === 0 ? t : t + (step - into);
  };
  for (let s = align(from); s < to; s = align(s + step)) out.push(s);
  return out;
}

/** "06:30" of minutes after midnight, round the clock: what an overnight rule reads. */
const clockOf = (minutes: number) => {
  const m = ((minutes % 1_440) + 1_440) % 1_440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * The times some providers keep every week for one client (`open.held`, ADR 2341), but for
 * `client`'s own, as rules `openRanges` reads.
 */
async function heldRows(
  ctx: HandlerContext,
  open: StaffedOpenDefinition,
  providers: readonly Provider[],
  client: string | null | undefined,
  firstDate: string,
  lastDate: string,
) {
  const def = open.held;
  const holds = def ? getObject(def.object) : undefined;
  const state = columnOf(holds, holds?.states?.field);
  if (!def || !holds || !state) return [];
  const col = (field: string) => columnOf(holds, field) as string;
  const rows = (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(orgReader(ctx.db), holds))
    .select([
      `${col(def.who)} as who`,
      `${col(def.client)} as client`,
      `${col(def.weekday)} as weekday`,
      `${col(def.minute)} as minute`,
      `${col(def.minutes)} as minutes`,
      `${col(def.zone)} as zone`,
      `${col(def.from)} as from`,
      `${col(def.until)} as until`,
      `${col(def.when)} as when`,
    ])
    .where(col(def.who), "in", jsonList(providers.map((p) => p.who)))
    .where(state, "in", jsonList(def.live))
    .where(col(def.from), "<=", lastDate)
    .where((eb) => eb.or([eb(col(def.until), "is", null), eb(col(def.until), ">=", firstDate)]))
    .execute()) as Record<string, unknown>[];
  return rows.flatMap((r) => {
    const weekday = WEEKDAYS[Number(r.weekday) - 1];
    const minutes = Number(r.minutes);
    const zone = text(r.zone);
    if (!flag(r.when) || !weekday || !(minutes > 0) || !zone) return [];
    if (client && r.client === client) return [];
    return [
      {
        who: String(r.who),
        kind: "weekly" as const,
        weekdays: weekday as string,
        start_time: clockOf(Number(r.minute)),
        end_time: clockOf(Number(r.minute) + minutes),
        from_date: String(r.from),
        until_date: text(r.until),
        starts_at: null,
        ends_at: null,
        zone,
        only_for: null,
      },
    ];
  });
}

/** The free start times a query asks for (see the top of this file). Reads only; writes nothing. */
export async function freeTimes(ctx: HandlerContext, query: FreeQuery): Promise<FreeTime[]> {
  const { object } = query;
  const def = object.staffed;
  const open = def?.open;
  const kindObject = kindObjectOf(object);
  const table = objectTableOf(object.name);
  if (!def || !open || !kindObject || !table) return [];
  const facts = await kindFacts(ctx, object, open, query.kind, query.seconds ? null : query.length);
  if (!facts) throw new NotFoundError(kindObject, query.kind);
  const length = query.seconds || facts.length;
  const { step } = facts;
  if (!length) return [];
  const at = query.location ?? null;
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  // Never a time that has started.
  const from = Math.max(query.from, now + 1);
  const to = Math.min(query.to, query.from + FREE_MAX_DAYS * 86_400);
  if (!(to > from)) return [];
  const providers = await providersOf(ctx, object, kindObject, query.kind, query.providers);
  if (!providers.length) return [];
  const accounts = providers.map((p) => p.account);
  const place = at ? await loadLocation(ctx, at) : undefined;
  const zone = place?.timezone ?? (await loadGeneralSettings(ctx.db)).timezone;
  // What a shift starting in from..to can touch, margins included.
  const lo = from - Math.max(facts.claimBefore, facts.roomBefore);
  const hi = to + length + Math.max(facts.claimAfter, facts.roomAfter);
  const firstDate = addDaysToDate(localParts(lo * 1000, zone).date, -2);
  const lastDate = localParts(hi * 1000, zone).date;

  // The customer's create rules: nothing is free for them when only staff book it.
  const states = object.states;
  const rules = query.customerRules ? states?.create : undefined;
  const values: Record<string, unknown> = {
    [def.kind]: query.kind,
    ...(def.zone ? { [def.zone]: zone } : {}),
    ...(states ? { [states.field]: states.initial } : {}),
    // The rules of the place it would be at (ADR 2280).
    ...(at && object.located && !object.located.via ? { [object.located.field]: at } : {}),
  };
  // Read org-wide, as the engine reads a customer's own create (a service's staff-only flag is
  // not the public's to read, yet it binds them).
  const host = Object.create(ctx, {
    principal: { value: orgReader(ctx.db).principal },
  }) as HandlerContext;
  const reader = pathReader(host, object, values);
  if (rules?.staffOnly && (await staffOnlySet(reader, rules.staffOnly))) return [];

  const [hours, away, claims] = await Promise.all([
    sql<{
      account_id: string;
      kind: "weekly" | "extra" | "day";
      weekdays: string | null;
      start_time: string | null;
      end_time: string | null;
      from_date: string | null;
      until_date: string | null;
      starts_at: string | null;
      ends_at: string | null;
      zone: string;
      only_for: string | null;
      location: string | null;
    }>`SELECT account_id, kind, weekdays, start_time, end_time, from_date, until_date, starts_at,
        ends_at, zone, only_for, location FROM core_staff_hours
      WHERE account_id IN ${jsonList(accounts)}`.execute(ctx.db),
    // Only time off that can still overlap: one-off ranges ending after the earliest start,
    // regular rules not ended before its first local date.
    sql<{
      account_id: string;
      kind: string;
      weekdays: string | null;
      start_time: string | null;
      end_time: string | null;
      from_date: string | null;
      until_date: string | null;
      starts_at: string | null;
      ends_at: string | null;
      zone: string;
    }>`SELECT account_id, kind, weekdays, start_time, end_time, from_date, until_date, starts_at,
        ends_at, zone FROM core_staff_away
      WHERE account_id IN ${jsonList(accounts)}
        AND ((kind != 'regular' AND ends_at > ${iso(from)} AND starts_at < ${iso(to + length)})
          OR (kind = 'regular' AND (until_date IS NULL OR until_date >= ${firstDate})))`.execute(
      ctx.db,
    ),
    sql<{
      account_id: string;
      object_type: string;
      record_id: string;
      starts: number;
      ends: number;
    }>`
      SELECT account_id, object_type, record_id, starts, ends FROM core_staff_time
      WHERE account_id IN ${jsonList(accounts)}
        AND starts < ${hi} AND ends > ${lo}`.execute(ctx.db),
  ]);

  // Shared by every provider: closures, the client's own shifts, then the rooms.
  const shared: Range[] = [];
  const closure = open.closedBy ? getObject(open.closedBy.object) : undefined;
  const fromCol = columnOf(closure, open.closedBy?.from);
  const untilCol = columnOf(closure, open.closedBy?.until);
  if (closure && fromCol && untilCol && !query.ignoring?.closed) {
    const atCol = closureAtColumn(closure, open.closedBy?.at);
    const rows = (await (ctx.db as AnyDb)
      .selectFrom(visibleSource(orgReader(ctx.db), closure))
      .select([`${fromCol} as from`, `${untilCol} as until`, ...(atCol ? [`${atCol} as at`] : [])])
      .where(fromCol, "<=", lastDate)
      .where(untilCol, ">=", firstDate)
      .execute()) as { from: string | null; until: string | null; at?: unknown }[];
    for (const r of rows) {
      if (!r.from || !r.until || r.until < r.from) continue;
      if (!shuts(closureAt(r.at), at)) continue;
      // Closed from its first local midnight to the one after its last date.
      shared.push({
        starts: midnight(r.from, zone) - length,
        ends: midnight(addDaysToDate(r.until, 1), zone),
      });
    }
  }
  const clientCol = columnOf(object, open.client);
  const startsCol = columnOf(object, def.starts);
  const endsCol = columnOf(object, def.ends);
  const stateCol = columnOf(object, states?.field);
  if (query.client && clientCol && startsCol && endsCol && stateCol) {
    const s = sql.raw(epochSeconds(startsCol));
    const e = sql.raw(epochSeconds(endsCol));
    const rows = await sql<{ starts: number; ends: number }>`
      SELECT ${s} AS starts, ${e} AS ends FROM ${sql.table(table)}
      WHERE ${sql.ref(clientCol)} = ${query.client} AND deleted_at IS NULL
        AND ${sql.ref(stateCol)} IN ${jsonList(def.live)}
        AND id != ${query.exclude ?? ""} AND ${s} < ${to + length} AND ${e} > ${from}`.execute(
      ctx.db,
    );
    for (const r of rows.rows) shared.push({ starts: r.starts - length, ends: r.ends });
  }
  const closed = merged(shared);

  // Rooms: the kind's, in order. One that is not claimed (not marked one booking at a time) is
  // always free; one in the Trash or gone is never offered.
  let rooms: { id: string; taken: Range[] | null }[] | null = null;
  if (facts.rooms?.length && object.occupies) {
    const occupies = object.occupies;
    const thing = getObject(occupies.thingObject);
    const placeCol = thing?.located?.via ? undefined : columnOf(thing, thing?.located?.field);
    const found = thing
      ? ((await (ctx.db as AnyDb)
          .selectFrom(visibleSource(orgReader(ctx.db), thing))
          .select(["id", ...onlyColumns(thing, occupies)])
          .where("id", "in", jsonList(facts.rooms))
          .where((eb) => (at && placeCol ? eb(placeCol, "=", at) : eb.val(true)))
          .execute()) as ({ id: string } & Record<string, unknown>)[])
      : [];
    const claimed = new Set(found.filter((r) => isClaimed(occupies, r)).map((r) => r.id));
    const held = claimed.size
      ? (
          await sql<{ thing_record: string; starts: number; ends: number }>`
            SELECT thing_record, starts, ends FROM ${ROOM_TIME} c
            WHERE thing_object = ${occupies.thingObject}
              AND thing_record IN ${jsonList([...claimed])}
              AND starts < ${hi} AND ends > ${lo}
              AND NOT (object_type = ${object.name} AND record_id = ${query.exclude ?? ""})`.execute(
            ctx.db,
          )
        ).rows
      : [];
    const there = new Set(found.map((r) => r.id));
    rooms = facts.rooms
      .filter((id) => there.has(id))
      .map((id) => ({
        id,
        taken: claimed.has(id)
          ? merged(
              held
                .filter((h) => h.thing_record === id)
                .map((h) => ({
                  starts: h.starts - length - facts.roomAfter,
                  ends: h.ends + facts.roomBefore,
                })),
            )
          : null,
      }));
    if (!rooms.length) return [];
  }

  // Each provider's open hours for the kind, and the start times their own time blocks.
  const kindRef: KindRef = { object: kindObject, id: query.kind };
  const queued = queuedClaims(ctx);
  const self = query.exclude ? key(object.name, query.exclude) : null;
  const kept = await heldRows(ctx, open, providers, query.client, firstDate, lastDate);
  const plans = providers.map((p) => {
    const own = hours.rows.filter((r) => r.account_id === p.account);
    const elsewhere = (r: { location: string | null }) =>
      at !== null && r.location !== null && r.location !== at;
    const ranges = openRanges(
      own.filter((r) => !elsewhere(r)),
      from,
      to + length,
      kindRef,
    );
    const busy: Range[] = [];
    // A day whose hours are at another location stands in place of that day's here too.
    for (const r of own) {
      if (r.kind !== "day" || !r.from_date || !elsewhere(r)) continue;
      busy.push({
        starts: midnight(r.from_date, r.zone) - length,
        ends: midnight(addDaysToDate(r.from_date, 1), r.zone),
      });
    }
    // Time off, read as open hours are (wall clock, overnight), then as start times it blocks.
    const offs = away.rows
      .filter((r) => r.account_id === p.account && !query.ignoring?.away)
      .map((r) =>
        r.kind === "regular"
          ? { ...r, kind: "weekly" as const, only_for: null }
          : { ...r, kind: "extra" as const, only_for: null },
      );
    for (const r of openRanges(offs, from, to + length)) {
      busy.push({ starts: r.starts - length, ends: r.ends });
    }
    // Claims, margins included, against this one's claim with its margins.
    const blocks = (starts: number, ends: number) =>
      busy.push({
        starts: starts - length - facts.claimAfter,
        ends: ends + facts.claimBefore,
      });
    for (const c of claims.rows) {
      if (c.account_id !== p.account) continue;
      const k = key(c.object_type, c.record_id);
      if (k === self || queued.has(k)) continue;
      blocks(c.starts, c.ends);
    }
    for (const [k, c] of queued) {
      if (k === self || !c || c.account !== p.account) continue;
      blocks(c.starts, c.ends);
    }
    // Times kept every week for somebody else (ADR 2341).
    const theirs = kept.filter((r) => r.who === p.who);
    for (const r of openRanges(theirs, lo, hi)) blocks(r.starts, r.ends);
    return { provider: p, ranges, busy: merged(busy) };
  });

  // The customer's window, its numbers read once for every start time.
  const inWindow = rules?.window
    ? await windowJudge(host, reader, rules.window, def.starts)
    : () => true;

  // Somebody lacking a certificate the kind needs is not free where that stops them (ADR 2460):
  // read once, and judged once for each person and day.
  const book = (await certificatesBlock(ctx.db)) ? await certificateBook(ctx.db, accounts) : null;
  const judged = new Map<string, boolean>();
  const certified = (account: string, starts: number) => {
    if (!book) return true;
    const dates = shiftDates(starts, starts + length, zone);
    const id = `${account}\u0000${dates.from}\u0000${dates.until}`;
    const known = judged.get(id);
    if (known !== undefined) return known;
    const ok = !gapsOn(book, account, kindRef, dates.from, dates.until).length;
    judged.set(id, ok);
    return ok;
  };

  const out: FreeTime[] = [];
  for (const s of query.exact
    ? [query.from].filter((s) => s >= from)
    : grid(from, to, step, zone)) {
    if (blocked(closed, s)) continue;
    const free = plans.filter(
      (p) =>
        covered(p.ranges, s, length) && !blocked(p.busy, s) && certified(p.provider.account, s),
    );
    if (!free.length) continue;
    const roomsFree = rooms
      ? rooms.filter((r) => r.taken === null || !blocked(r.taken, s)).map((r) => r.id)
      : [];
    if (rooms && !roomsFree.length) continue;
    if (!inWindow(s * 1000)) continue;
    out.push({
      starts: s,
      ends: s + length,
      providers: free.map((p) => p.provider),
      rooms: roomsFree,
    });
  }
  return out;
}

/** Why one start time is not free (ADR 2341): closed then, whoever gives it away, or anything else. */
export type NotFreeReason = "closed" | "away" | "busy";

/**
 * Why nobody asked about is free at `query.from`: found by asking again as if the business were
 * open, then as if nobody were away. For a shipped pack's automation, or a person, to say; never
 * for a customer or an assistant, who are told only that a time is not free (ADR 0629).
 */
export async function whyNotFree(ctx: HandlerContext, query: FreeQuery): Promise<NotFreeReason> {
  const freeIf = async (ignoring: NonNullable<FreeQuery["ignoring"]>) =>
    (await freeTimes(ctx, { ...query, exact: true, ignoring })).length > 0;
  if (await freeIf({ closed: true })) return "closed";
  if (await freeIf({ away: true })) return "away";
  return (await freeIf({ away: true, closed: true })) ? "closed" : "busy";
}

// --- The customer's check (ADR 0763) -------------------------------------------------------------

/** A refusal of a customer's write that is not on a free time; it never says why. */
function notFree(message: string, field?: string): ConflictError {
  return new ConflictError(message, { rule: "not_free_time", ...(field ? { field } : {}) });
}

/**
 * Whether a write of `object` asks the customer's check: a create, or a change of who, when,
 * what, the room or the client, or a move into a live state.
 */
function asksCheck(
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): boolean {
  const def = object.staffed;
  if (!def?.open?.customer) return false;
  const stateField = object.states?.field;
  const live = (values: Record<string, unknown> | null) =>
    !!values && !!stateField && def.live.includes(values[stateField] as string);
  if (!live(after)) return false;
  if (before === null || !live(before)) return true;
  const same = (f: string | undefined) =>
    !f || sortedJson(before[f] ?? null) === sortedJson(after[f] ?? null);
  return ![
    def.who.field,
    def.starts,
    def.ends,
    def.kind,
    def.open.length.choice?.by,
    def.open.client,
    object.occupies?.thing,
  ].every(same);
}

/**
 * A customer's or the public's create or move of a booked shift (`staffed.open.customer`) must be
 * on a time `freeTimes` answers (ADR 0763): its provider free then, its length the kind's, and its
 * room one of the kind's free then. Judged in the batch that writes it, by every door (a pack's
 * tool, a customer's record write, the typed client, a held record the host makes for them);
 * the database's triggers still decide a race. Staff are warned instead (`outside_hours`,
 * `client_busy`, beside `unavailable` and `not_qualified`). The create rules' window is the
 * transition engine's own (ADR 0503), judged there with its own answer.
 */
export async function assertOnFreeTime(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string | null,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): Promise<void> {
  const def = object.staffed;
  const open = def?.open;
  if (!def || !open || !asksCheck(object, before, after)) return;
  const who = text(after[def.who.field]);
  const kind = text(after[def.kind]);
  const starts = instantSeconds(after[def.starts]);
  const ends = instantSeconds(after[def.ends]);
  if (!who || !kind || starts === null || ends === null) {
    const field = !who ? def.who.field : !kind ? def.kind : def.starts;
    throw new ValidationError(`${object.label}: choose who, what and a free time`, {
      field,
      rule: "not_free_time",
    });
  }
  const [time] = await freeTimes(ctx, {
    object,
    kind,
    length: open.length.choice ? text(after[open.length.choice.by]) : null,
    // Moved from another: as long as that one was booked for (ADR 2120, as amended).
    seconds: before === null ? lastsOf(object, await keptByMove(ctx, object, after)) : null,
    from: starts,
    to: starts + 1,
    providers: [who],
    client: open.client ? text(after[open.client]) : null,
    exclude: id,
    location: await locationOfRecord(ctx, object, after),
    customerRules: false,
  });
  if (!time || time.starts !== starts || !time.providers.length) {
    throw notFree("That time is not free. Nothing was changed: choose another free time.");
  }
  if (ends !== time.ends) {
    throw notFree(
      `${object.label}: a free time is ${(time.ends - time.starts) / 60} minutes long`,
      def.ends,
    );
  }
  // The room: exactly one of the kind's, free then; none at all when the kind needs none (a
  // customer never takes a room the service does not use, the review of PR #430).
  const thing = object.occupies?.thing;
  if (thing) {
    const chosen = ids(after[thing]);
    const ok = time.rooms.length
      ? chosen.length === 1 && time.rooms.includes(chosen[0] as string)
      : chosen.length === 0;
    if (!ok) throw notFree("That room is not free then. Nothing was changed.", thing);
  }
  // The client's other bookings, again inside the batch: the read above cannot see one another
  // batch commits meanwhile (migration 1092).
  const client = open.client ? text(after[open.client]) : null;
  if (client && !ctx.simulation) ctx.write(clientGuard(object, id, client, starts, ends));
}

/**
 * The statement that fails the batch when the client holds another live shift of `object`
 * overlapping `starts`..`ends` once the batch runs (migration 1092): one client's bookings racing
 * each other commit one at most.
 */
function clientGuard(
  object: ObjectDefinition,
  id: string | null,
  client: string,
  starts: number,
  ends: number,
): CompiledQuery {
  const def = object.staffed as NonNullable<ObjectDefinition["staffed"]>;
  const table = objectTableOf(object.name) as string;
  const col = (f: string | undefined) => columnOf(object, f) as string;
  const s = epochSeconds(col(def.starts));
  const e = epochSeconds(col(def.ends));
  return CompiledQuery.raw(
    `INSERT INTO core_client_guard (object_type, record_id, clashes) SELECT ?, ?, count(*) FROM ${table} ` +
      `WHERE ${col(def.open?.client)} = ? AND deleted_at IS NULL AND ${col(object.states?.field)} IN (${def.live.map(literal).join(", ")}) ` +
      `AND id != ? AND ${s} < ? AND ${e} > ?`,
    [object.name, id ?? "", client, id ?? "", ends, starts],
  );
}

// --- The room the host chooses (stage 49 step 5, ADR 0764) ----------------------------------------

/**
 * The room a new booked shift (`staffed.open.rooms`, an appointment) takes when its writer named
 * none: the first of its kind's rooms free for its time with the room's margins, in the kind's
 * order (a room not marked one booking at a time is always free). Undefined when the host has
 * nothing to choose: a room was named, the kind needs none, or the record is not live or has no
 * time yet. When every room the kind may use is taken it is refused (`conflict`, `rule:
 * "room_taken"`), as the claim's trigger would refuse it, naming no other record. The trigger
 * still decides a race.
 */
export async function hostRoomFor(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<string | undefined> {
  const def = object.staffed;
  const open = def?.open;
  const occupies = object.occupies;
  if (!def || !open?.rooms || !occupies) return undefined;
  if (ids(values[occupies.thing]).length) return undefined;
  const stateField = object.states?.field;
  // A create that names no state starts in the initial one.
  const state = stateField ? (text(values[stateField]) ?? object.states?.initial) : null;
  if (typeof state !== "string" || !occupies.live.includes(state)) return undefined;
  const kind = text(values[def.kind]);
  const starts = instantSeconds(values[def.starts]);
  const ends = instantSeconds(values[def.ends]);
  if (!kind || starts === null || ends === null || !(ends > starts)) return undefined;
  const facts = await kindFacts(ctx, object, open, kind);
  if (!facts?.rooms?.length) return undefined;
  const thing = getObject(occupies.thingObject);
  const found = thing
    ? ((await (ctx.db as AnyDb)
        .selectFrom(visibleSource(orgReader(ctx.db), thing))
        .select(["id", ...onlyColumns(thing, occupies)])
        .where("id", "in", jsonList(facts.rooms))
        .execute()) as ({ id: string } & Record<string, unknown>)[])
    : [];
  const there = new Set(found.map((r) => r.id));
  const claimed = found.filter((r) => isClaimed(occupies, r)).map((r) => r.id);
  const from = starts - facts.roomBefore;
  const to = ends + facts.roomAfter;
  const held = new Set(
    claimed.length
      ? (
          await sql<{ thing_record: string }>`
            SELECT DISTINCT thing_record FROM ${ROOM_TIME} c
            WHERE thing_object = ${occupies.thingObject}
              AND thing_record IN ${jsonList(claimed)}
              AND starts < ${to} AND ends > ${from}`.execute(ctx.db)
        ).rows.map((r) => r.thing_record)
      : [],
  );
  const free = facts.rooms.find((id) => there.has(id) && !held.has(id));
  if (free) return free;
  throw new ConflictError(
    `No ${(thing?.label ?? "room").toLowerCase()} this ${object.label.toLowerCase()} may use is free then. Nothing was changed: choose another time.`,
    { rule: "room_taken", field: occupies.thing },
  );
}
