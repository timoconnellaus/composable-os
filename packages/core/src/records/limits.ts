// Limits on how much one Person books (stage 153, ADR 2131): the most they hold at once, the most
// in a day, two at the same time, two in a row (the SDK's LimitsSpec). They bind a customer's own
// write, on the web, in the app, through their AI client or a pack's tool, and a place held for
// them while they pay. Staff and the host are not bound: staff read what a booking passes
// (`limitsPassed`) and go on.
//
// The rule is the database's: a guard row in the write's batch counts the Person's other records
// as they are once the batch runs, after whatever committed before it (migration 2330), so two
// phones booking at once never go past a limit. The read before it gives the refusal its words,
// and the approval queue's dry run (whose writes are discarded) its answer.
import { LIMIT_RULES, type LimitRule } from "@composable-os/sdk";
import { CompiledQuery } from "kysely";
import { ConflictError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject } from "../fields/index.ts";
import type { LimitsDefinition, ObjectDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { loadGeneralSettings } from "../settings.ts";
import { epochSeconds } from "../staffing/sql.ts";
import { instantSeconds, localDay } from "../time/local.ts";
import type { Reader } from "../visibility/index.ts";
import { viewColumnOf } from "./columns.ts";
import { assertUnique } from "./unique.ts";
import { type PathReader, pathReader } from "./windows.ts";

/** Another of the Person's records, as a refusal names it. */
export interface HeldRecord {
  id: string;
  /** What it is of (the class), else the record's own title. */
  title: string | null;
  startsAt: string;
  endsAt: string;
}

/** A limit a record would pass. */
export interface LimitPassed {
  rule: LimitRule;
  /** The number of the limit: how many at once or in a day; minutes for `in_row`; 1 for `overlap`. */
  most: number;
  /** How many of theirs count towards it now. */
  count: number;
  /** The one it is at the same time as, or next to. */
  other?: HeldRecord | undefined;
}

/** A limit's refusal as its details give it; `rule` is `limit_<the limit>`. */
export interface LimitRefusalDetails extends Omit<LimitPassed, "rule"> {
  rule: `limit_${LimitRule}`;
  object: string;
}

const text = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/** The limits as the extension's settings have them now; an empty one is none. */
export interface LimitNumbers {
  atOnce: number | null;
  inDay: number | null;
  inRow: number | null;
  overlap: boolean;
}

/** Reads the settings a declaration names. `overlap` true: two at the same time are refused. */
export async function limitNumbers(
  def: LimitsDefinition,
  reader: Pick<PathReader, "setting">,
): Promise<LimitNumbers> {
  const whole = async (name: string | undefined) => {
    if (name === undefined) return null;
    const value = await reader.setting(name);
    const n = value === null || value === "" ? Number.NaN : Number(value);
    return Number.isFinite(n) && n >= 1 ? Math.trunc(n) : null;
  };
  return {
    atOnce: await whole(def.atOnce),
    inDay: await whole(def.inDay),
    inRow: await whole(def.inRow),
    overlap: def.overlap !== undefined && (await reader.setting(def.overlap)) === false,
  };
}

const anyLimit = (n: LimitNumbers) =>
  n.atOnce !== null || n.inDay !== null || n.inRow !== null || n.overlap;

/** Where the declaration's times are, in SQL: the record (`b`) and what it is of (`t`). */
interface LimitTables {
  from: string;
  person: string;
  state: string;
  starts: string;
  ends: string;
  title: string;
  on: string;
}

function tablesOf(object: ObjectDefinition, def: LimitsDefinition): LimitTables | null {
  const table = objectTableOf(object.name);
  const column = (of: ObjectDefinition, name: string | undefined) => {
    const field = of.fields.find((f) => f.name === name);
    return field ? viewColumnOf(field) : null;
  };
  const person = column(object, def.person);
  const state = column(object, object.states?.field);
  if (!table || !person || !state) return null;
  const own = def.starts.split(".");
  if (own.length === 1) {
    const starts = column(object, def.starts);
    const ends = column(object, def.ends);
    const title = column(object, object.titleField);
    if (!starts || !ends) return null;
    return {
      from: `${table} b`,
      person: `b.${person}`,
      state: `b.${state}`,
      starts: epochSeconds(`b.${starts}`),
      ends: epochSeconds(`coalesce(b.${ends}, b.${starts})`),
      title: title ? `b.${title}` : "NULL",
      on: "NULL",
    };
  }
  const relation = object.fields.find((f) => f.name === own[0]);
  const target = relation?.options?.to ? getObject(relation.options.to) : undefined;
  const targetTable = target ? objectTableOf(target.name) : undefined;
  const link = relation ? viewColumnOf(relation) : null;
  if (!target || !targetTable || !link) return null;
  const starts = column(target, own[1]);
  const ends = column(target, def.ends.split(".")[1]);
  const title = column(target, target.titleField);
  if (!starts || !ends) return null;
  return {
    from: `${table} b JOIN ${targetTable} t ON t.id = b.${link}`,
    person: `b.${person}`,
    state: `b.${state}`,
    starts: epochSeconds(`t.${starts}`),
    ends: epochSeconds(`coalesce(t.${ends}, t.${starts})`),
    title: title ? `t.${title}` : "NULL",
    on: `b.${link}`,
  };
}

/** One of the Person's counted records, in whole unix seconds. */
export interface CountedRecord {
  id: string;
  on: string | null;
  title: string | null;
  starts: number;
  ends: number;
}

/** The most of one Person's records read for the words of a refusal; the guard counts them all. */
const COUNTED_MAX = 1_000;

/** The Person's records in a counted state that end after `since` (unix seconds), first first. */
export async function countedRecords(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  def: LimitsDefinition,
  person: string,
  since: number,
): Promise<CountedRecord[]> {
  const t = tablesOf(object, def);
  if (!t) return [];
  const { rows } = await ctx.db.executeQuery<{
    id: string;
    on_id: string | null;
    title: string | null;
    starts: number | string | null;
    ends: number | string | null;
  }>(
    CompiledQuery.raw(
      `SELECT b.id AS id, ${t.on} AS on_id, ${t.title} AS title, ${t.starts} AS starts, ${t.ends} AS ends ` +
        `FROM ${t.from} WHERE ${t.person} = ? AND b.deleted_at IS NULL ` +
        `AND ${t.state} IN (${def.states.map(() => "?").join(", ")}) AND ${t.ends} > ? ` +
        `ORDER BY ${t.starts}, b.id LIMIT ${COUNTED_MAX}`,
      [person, ...def.states, since],
    ),
  );
  return rows
    .filter((r) => r.starts !== null)
    .map((r) => ({
      id: r.id,
      on: r.on_id,
      title: r.title,
      starts: Number(r.starts),
      ends: Number(r.ends ?? r.starts),
    }));
}

/** When the record judged is, in whole unix seconds, with the local day it starts on. */
export interface LimitTarget {
  starts: number;
  ends: number;
  dayFrom: number;
  dayTo: number;
}

export function limitTarget(starts: number, ends: number | null, zone: string): LimitTarget {
  const day = localDay(starts * 1000, zone);
  return {
    starts,
    ends: ends ?? starts,
    dayFrom: Math.floor(Date.parse(day.from) / 1000),
    dayTo: Math.floor(Date.parse(day.to) / 1000),
  };
}

/** From when a Person's records matter to a target: not ended, on its day, or just before it. */
export function countedSince(target: LimitTarget, numbers: LimitNumbers, now: number): number {
  return Math.min(now, target.dayFrom, target.starts - (numbers.inRow ?? 0) * 60 - 1);
}

const asHeld = (r: CountedRecord): HeldRecord => ({
  id: r.id,
  title: r.title,
  startsAt: new Date(r.starts * 1000).toISOString(),
  endsAt: new Date(r.ends * 1000).toISOString(),
});

/** Which limits a record at `target` would pass beside `others`, in the order they are judged. */
export function judgeLimits(
  others: readonly CountedRecord[],
  numbers: LimitNumbers,
  target: LimitTarget,
  now: number,
): LimitPassed[] {
  const out: LimitPassed[] = [];
  if (numbers.overlap) {
    const at = others.filter((o) => o.starts < target.ends && o.ends > target.starts);
    if (at[0]) out.push({ rule: "overlap", most: 1, count: at.length, other: asHeld(at[0]) });
  }
  if (numbers.inRow !== null) {
    const gap = numbers.inRow * 60;
    const next = others.filter(
      (o) =>
        (o.starts >= target.ends && o.starts - target.ends <= gap) ||
        (target.starts >= o.ends && target.starts - o.ends <= gap),
    );
    if (next[0]) {
      out.push({
        rule: "in_row",
        most: numbers.inRow,
        count: next.length,
        other: asHeld(next[0]),
      });
    }
  }
  if (numbers.inDay !== null) {
    const count = others.filter(
      (o) => o.starts >= target.dayFrom && o.starts < target.dayTo,
    ).length;
    if (count >= numbers.inDay) out.push({ rule: "in_day", most: numbers.inDay, count });
  }
  if (numbers.atOnce !== null) {
    const count = others.filter((o) => o.ends > now).length;
    if (count >= numbers.atOnce) out.push({ rule: "at_once", most: numbers.atOnce, count });
  }
  return out;
}

/** What a refusal says when nothing nearer the person words it (a pack's screen has its own). */
export function limitMessage(object: ObjectDefinition, passed: LimitPassed): string {
  const many = (object.plural ?? object.label).toLowerCase();
  const other = passed.other?.title;
  switch (passed.rule) {
    case "overlap":
      return other
        ? `They are in ${other} at the same time.`
        : "They have another at the same time.";
    case "in_row":
      return other
        ? `It is within ${passed.most} minutes of ${other}, and two in a row are not allowed.`
        : "Two in a row are not allowed.";
    case "in_day":
      return `They have ${passed.count} ${many} that day, and the most in a day is ${passed.most}.`;
    default:
      return `They have ${passed.count} ${many}, and the most at once is ${passed.most}.`;
  }
}

const limitError = (object: ObjectDefinition, passed: LimitPassed) => {
  const { rule, ...rest } = passed;
  const details: LimitRefusalDetails = { rule: `limit_${rule}`, object: object.name, ...rest };
  return new ConflictError(limitMessage(object, passed), details);
};

/** The guard rows of a write: each limit set counts once the batch runs. */
function guards(
  object: ObjectDefinition,
  def: LimitsDefinition,
  t: LimitTables,
  numbers: LimitNumbers,
  target: LimitTarget,
  write: { id: string; leaving: string; person: string; now: number },
): CompiledQuery[] {
  const guard = (rule: LimitRule, most: number, where: string, values: readonly number[]) =>
    CompiledQuery.raw(
      `INSERT INTO core_limit_guard (object_type, record_id, rule, most, others) SELECT ?, ?, ?, ?, count(*) FROM ${t.from} ` +
        `WHERE ${t.person} = ? AND b.deleted_at IS NULL AND ${t.state} IN (${def.states.map(() => "?").join(", ")}) ` +
        `AND b.id NOT IN (?, ?) AND ${where}`,
      [
        object.name,
        write.id,
        rule,
        most,
        write.person,
        ...def.states,
        write.id,
        write.leaving,
        ...values,
      ],
    );
  const out: CompiledQuery[] = [];
  if (numbers.overlap) {
    out.push(
      guard("overlap", 1, `${t.starts} < ? AND ${t.ends} > ?`, [target.ends, target.starts]),
    );
  }
  if (numbers.inRow !== null) {
    const gap = numbers.inRow * 60;
    out.push(
      guard(
        "in_row",
        1,
        `((${t.starts} >= ? AND ${t.starts} <= ?) OR (${t.ends} <= ? AND ${t.ends} >= ?))`,
        [target.ends, target.ends + gap, target.starts, target.starts - gap],
      ),
    );
  }
  if (numbers.inDay !== null) {
    out.push(
      guard("in_day", numbers.inDay, `${t.starts} >= ? AND ${t.starts} < ?`, [
        target.dayFrom,
        target.dayTo,
      ]),
    );
  }
  if (numbers.atOnce !== null) {
    out.push(guard("at_once", numbers.atOnce, `${t.ends} > ?`, [write.now]));
  }
  return out;
}

const counted = (
  object: ObjectDefinition,
  def: LimitsDefinition,
  values: Record<string, unknown>,
) => def.states.includes(text(values[object.states?.field ?? ""]) ?? object.states?.initial ?? "");

/**
 * Refuses a customer's write that would leave them past a limit, and queues the guard that holds
 * it at commit. Judged when the record comes to count (made in a counted state, or moved into one
 * from a state not counted) or changes when it is; a waiter taking a place counted already.
 */
export async function assertLimits(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string | null,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): Promise<void> {
  const def = object.limits;
  if (!def || !counted(object, def, after)) return;
  const sources = [def.person, def.starts.split(".")[0], def.ends.split(".")[0]] as string[];
  if (
    before &&
    counted(object, def, before) &&
    sources.every((name) => (before[name] ?? null) === (after[name] ?? null))
  ) {
    return;
  }
  // A guest held a place while they pay is nobody yet: there is nothing to count.
  const person = text(after[def.person]);
  const t = tablesOf(object, def);
  if (!person || !t) return;
  const reader = pathReader(ctx, object, after);
  const numbers = await limitNumbers(def, reader);
  if (!anyLimit(numbers)) return;
  const starts = instantSeconds(await reader.read(def.starts));
  if (starts === null) return;
  // Someone already booked on it is told so, not that it is at the same time as itself.
  await assertUnique(ctx, object, id ?? "", after);
  const zone =
    (def.zone ? text(await reader.read(def.zone)) : null) ??
    (await loadGeneralSettings(ctx.db)).timezone;
  const target = limitTarget(starts, instantSeconds(await reader.read(def.ends)), zone);
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  // One moved to another time gives its own place up in the same batch (ADR 0551): not counted.
  const moved =
    before === null && object.allowance?.kind === "spender"
      ? object.allowance.movedFrom?.field
      : undefined;
  const leaving = (moved ? text(after[moved]) : null) ?? "";
  const others = await countedRecords(ctx, object, def, person, countedSince(target, numbers, now));
  const [passed] = judgeLimits(
    others.filter((o) => o.id !== id && o.id !== leaving),
    numbers,
    target,
    now,
  );
  if (passed) throw limitError(object, passed);
  if (ctx.simulation) return;
  ctx.write(
    ...guards(object, def, t, numbers, target, {
      id: id ?? "",
      leaving,
      person,
      now,
    }),
  );
}

export { LIMIT_RULES, type LimitRule };

/** What `limitsPassed` needs of the page of records it judges. */
export interface LimitsReader {
  /** Not counting those on the record judged (`on`), nor one being given up (`leaving`). */
  passed(target: LimitTarget, on: string, leaving?: string): LimitPassed[];
}

/**
 * The limits a Person's next record would pass, for telling staff before they go on and a screen
 * before it asks: one read of their records for however many are judged.
 */
export async function limitsReader(
  ctx: Reader & { readonly now: string },
  object: ObjectDefinition,
  person: string | null,
  reader: Pick<PathReader, "setting">,
  targets: readonly LimitTarget[],
): Promise<LimitsReader> {
  const none: LimitsReader = { passed: () => [] };
  const def = object.limits;
  if (!def || !person || !targets.length) return none;
  const numbers = await limitNumbers(def, reader);
  if (!anyLimit(numbers)) return none;
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  const since = Math.min(...targets.map((t) => countedSince(t, numbers, now)));
  const others = await countedRecords(ctx, object, def, person, since);
  return {
    passed: (target, on, leaving) =>
      judgeLimits(
        others.filter((o) => o.id !== leaving && o.on !== on),
        numbers,
        target,
        now,
      ),
  };
}

/** Someone on a record who has another at the time it is, or is being moved to. */
export interface TimeClash {
  /** The record they are on (the class moved). */
  on: string;
  /** The Person's id; whoever shows it reads the name as its caller may (visibility/entry.ts). */
  person: string;
  other: HeldRecord;
}

/** The most people named. */
const CLASHES_MAX = 100;

/**
 * Who holds a place on one of the records `on` (classes) and has another at the same time: at
 * `times` when a move is only being asked about, else at the time each is now. For telling staff
 * who a move puts in two places at once; both are kept, this only reads.
 */
export async function clashesOn(
  ctx: Pick<HandlerContext, "db">,
  object: ObjectDefinition,
  on: readonly string[],
  times?: { starts: number; ends: number },
): Promise<TimeClash[]> {
  const def = object.limits;
  const t = def ? tablesOf(object, def) : null;
  if (!def || !t || t.on === "NULL" || !on.length) return [];
  // The same tables again as `m` and `n`: the Person's place on the record asked about.
  const mine = (sql: string) => sql.replace(/\bb\./g, "m.").replace(/\bt\./g, "n.");
  const from = mine(t.from.replace(" b JOIN ", " m JOIN ").replace(" t ON ", " n ON "));
  const inStates = `IN (${def.states.map(() => "?").join(", ")})`;
  const { rows } = await ctx.db.executeQuery<{
    on_id: string;
    person_id: string;
    id: string;
    title: string | null;
    starts: number | string;
    ends: number | string;
  }>(
    CompiledQuery.raw(
      `SELECT ${mine(t.on)} AS on_id, ${mine(t.person)} AS person_id, b.id AS id, ${t.title} AS title, ` +
        `${t.starts} AS starts, ${t.ends} AS ends FROM ${from} ` +
        `JOIN (${t.from}) ON ${t.person} = ${mine(t.person)} AND ${t.on} <> ${mine(t.on)} ` +
        `AND ${t.starts} < ${times ? "?" : mine(t.ends)} AND ${t.ends} > ${times ? "?" : mine(t.starts)} ` +
        `WHERE ${mine(t.on)} IN (${on.map(() => "?").join(", ")}) AND m.deleted_at IS NULL ` +
        `AND ${mine(t.state)} ${inStates} AND b.deleted_at IS NULL AND ${t.state} ${inStates} ` +
        `ORDER BY ${mine(t.starts)}, person_id, ${t.starts} LIMIT ${CLASHES_MAX}`,
      [...(times ? [times.ends, times.starts] : []), ...on, ...def.states, ...def.states],
    ),
  );
  return rows.map((r) => ({
    on: r.on_id,
    person: r.person_id,
    other: {
      id: r.id,
      title: r.title,
      startsAt: new Date(Number(r.starts) * 1000).toISOString(),
      endsAt: new Date(Number(r.ends) * 1000).toISOString(),
    },
  }));
}
