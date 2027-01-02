import { CompiledQuery, type Kysely, sql } from "kysely";
import { sameJson } from "../ai/sorted-json.ts";
import { addDaysToDate } from "../automations/cron.ts";
import {
  checklistTemplateFields,
  checklistViaFields,
  holdersCarryChecklist,
} from "../checklists/index.ts";
import { assertOversees, overseesOf } from "../checklists/overseers.ts";
import { checklistDeclarersOf } from "../checklists/writes.ts";
import { ConflictError, ValidationError } from "../errors.ts";
import { objectTableOf } from "../extensions/schema.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition, StaffedDefinition } from "../fields/types.ts";
import type { HandlerContext } from "../operation.ts";
import { isStaffPersonsCall } from "../records/anyway.ts";
import { callerOf, type Mover } from "../records/transitions.ts";
import {
  instantSeconds,
  isoWeekday,
  localParts,
  parseLocalTime,
  wallClockOf,
  wallClockToInstant,
} from "../time/local.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";
import {
  type CertificateGap,
  certificatesBlock,
  gapLines,
  gapWords,
  shiftGaps,
  todayOf,
} from "./certificates.ts";
import { shiftRemoved, shiftWritten } from "./changes.ts";
import { openCovers, WEEKDAYS } from "./hours.ts";
import { kindObjectOf } from "./kinds.ts";
import { whenOf } from "./offers.ts";
import {
  actingAccount,
  assertMayRoster,
  mayRoster,
  queueNotice,
  rosterers,
  rosterNumbers,
  shiftLink,
} from "./rosterers.ts";
import { epochSeconds, literal, marginSeconds, type StaffedTables, selectClaims } from "./sql.ts";

/** One account's claim on a span of time: unix seconds, half-open, margins included. */
export interface Claim {
  account: string;
  starts: number;
  ends: number;
}

/** What a shift's values give. */
export interface Shift {
  /** It has a person (a coach profile, or a user), with an account or not. */
  covered: boolean;
  /** The staff account working it, when it has one. */
  account: string | null;
  starts: number | null;
  ends: number | null;
  /** In a live state (the caller knows whether it is in the Trash). */
  live: boolean;
  /** The kind record (a class type), when it has one. */
  kind: string | null;
  /** Seconds kept free before and after it, read from its kind (ADR 0760); 0 without margins. */
  before: number;
  after: number;
  /** A booked shift's client (`staffed.open.client`, ADR 0763), when it has one. */
  client?: string | null;
}

/** A warning a write is made with (ADR 0622). */
export interface StaffWarning {
  code:
    | "unavailable"
    | "not_qualified"
    | "uncovered"
    | "certificate"
    | "outside_hours"
    | "client_busy";
  object: string;
  id: string;
  account: string | null;
  message: string;
}

/** The other shift a write would clash with: its own time, without its margins. */
export interface Clash {
  object: string;
  id: string;
  starts: number;
  ends: number;
}

// biome-ignore lint/suspicious/noExplicitAny: x_* tables are not in CoreDatabase; names come from the registry.
type AnyDb = Kysely<any>;

const key = (object: string, id: string) => `${object}\u0000${id}`;
const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();

// --- What one batch queued ------------------------------------------------------------------------

interface StaffBatch {
  /** Claims this batch wrote (a claim) or released (null), by record. */
  claims: Map<string, Claim | null>;
  /** Warnings each write in this batch was made with, by record. */
  warnings: Map<string, StaffWarning[]>;
  /** The offer this batch takes (ADR 0623): its write of the person is the take's. */
  taking: string | null;
}

const batches = new WeakMap<object, StaffBatch>();

/** What this batch has queued (keyed on the context's `write`, shared by the whole batch). */
function batchOf(ctx: { write: object }): StaffBatch {
  let state = batches.get(ctx.write);
  if (!state) {
    state = { claims: new Map(), warnings: new Map(), taking: null };
    batches.set(ctx.write, state);
  }
  return state;
}

/**
 * The claims this batch has written (a claim) or released (null), by `object\u0000id`: free times
 * read them over what is held (ADR 0763).
 */
export function queuedClaims(ctx: { write: object }): ReadonlyMap<string, Claim | null> {
  return batchOf(ctx).claims;
}

/** Notes that this batch takes `offer` (ADR 0623): the person's write that follows is the take's. */
export function noteTaking(ctx: { write: object }, offer: string): void {
  batchOf(ctx).taking = offer;
}

/** The warnings the writes of this batch to `object`'s record `id` were made with. */
export function warningsOf(ctx: { write: object }, object: string, id: string): StaffWarning[] {
  return batchOf(ctx).warnings.get(key(object, id)) ?? [];
}

// --- Reading a shift ------------------------------------------------------------------------------

/** The account of a coach profile (or another holder): its user field, in or out of the Trash. */
async function holderAccount(
  ctx: HandlerContext,
  def: StaffedDefinition,
  holderId: string,
): Promise<string | null> {
  const holder = def.who.object ? getObject(def.who.object) : undefined;
  const table = holder ? objectTableOf(holder.name) : undefined;
  const column = holder?.fields.find((f) => f.name === def.who.account)?.column;
  if (!table || !column) return null;
  const row = await (ctx.db as AnyDb)
    .selectFrom(table)
    .select(`${column} as account`)
    .where("id", "=", holderId)
    .executeTakeFirst();
  return text(row?.account);
}

/**
 * The seconds a kind record keeps free before and after its shifts (ADR 0760), read from its row
 * by the same expression the triggers use (staffing/sql.ts), in or out of the Trash.
 */
async function marginsOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  kind: string | null,
): Promise<{ before: number; after: number }> {
  const def = object.staffed;
  if (!def || kind === null || (!def.claimBefore && !def.claimAfter))
    return { before: 0, after: 0 };
  const kindObject = kindObjectOf(object);
  const target = kindObject ? getObject(kindObject) : undefined;
  const table = kindObject ? objectTableOf(kindObject) : undefined;
  const column = (path: { field: string } | undefined) => {
    const local = path?.field.split(".")[1];
    return local ? target?.fields.find((f) => f.name === local)?.column : undefined;
  };
  if (!table) return { before: 0, after: 0 };
  // SQLite's scalar MAX/MIN, Postgres's greatest/least (staffing/sql.ts).
  const row = await sql
    .raw<{ before: number; after: number }>(
      `SELECT ${marginSeconds(column(def.claimBefore))} AS before, ${marginSeconds(column(def.claimAfter))} AS after FROM ${table} m WHERE m.id = ${literal(kind)}`,
    )
    .execute(ctx.db);
  return {
    before: Number(row.rows[0]?.before ?? 0),
    after: Number(row.rows[0]?.after ?? 0),
  };
}

/** The shift a staffed object's values describe. */
export async function shiftOf(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<Shift | null> {
  const def = object.staffed;
  if (!def) return null;
  const who = text(values[def.who.field]);
  const account = who === null ? null : def.who.account ? await holderAccount(ctx, def, who) : who;
  const stateField = object.states?.field;
  const state = stateField ? values[stateField] : null;
  const kind = text(values[def.kind]);
  const starts = instantSeconds(values[def.starts]);
  const ends = instantSeconds(values[def.ends]);
  // Only the margins still ahead count, as the triggers derive them (staffing/sql.ts): the
  // buffer before until the shift starts, the buffer after until it has passed.
  const margins = await marginsOf(ctx, object, kind);
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  return {
    covered: who !== null,
    account,
    starts,
    ends,
    live: typeof state === "string" && def.live.includes(state),
    kind,
    before: starts !== null && starts > now ? margins.before : 0,
    after: ends !== null && ends + margins.after > now ? margins.after : 0,
    ...(def.open?.client ? { client: text(values[def.open.client]) } : {}),
  };
}

/** The claim a shift holds, exactly as the triggers derive it (staffing/sql.ts), or null. */
export function claimOf(shift: Shift | null): Claim | null {
  if (!shift?.live || !shift.account || shift.starts === null || shift.ends === null) return null;
  if (!(shift.ends > shift.starts)) return null;
  // Widened by the minutes kept free around it (ADR 0760).
  return {
    account: shift.account,
    starts: shift.starts - shift.before,
    ends: shift.ends + shift.after,
  };
}

/**
 * Another shift of the claim's account overlapping it, as held now with what this batch queued
 * (a claim written or released earlier in the batch counts as written), or null.
 */
export async function clashWith(
  ctx: HandlerContext,
  object: string,
  id: string | null,
  claim: Claim,
): Promise<Clash | null> {
  const self = id === null ? null : key(object, id);
  const queued = batchOf(ctx).claims;
  const held = await ctx.db
    .selectFrom("core_staff_time")
    .select(["object_type", "record_id", "starts", "ends", "margin_before", "margin_after"])
    .where("account_id", "=", claim.account)
    .where("starts", "<", claim.ends)
    .where("ends", ">", claim.starts)
    .limit(200)
    .execute();
  for (const row of held) {
    const k = key(row.object_type, row.record_id);
    if (k === self || queued.has(k)) continue;
    return {
      object: row.object_type,
      id: row.record_id,
      starts: row.starts + row.margin_before,
      ends: row.ends - row.margin_after,
    };
  }
  for (const [k, other] of queued) {
    if (k === self || !other || other.account !== claim.account) continue;
    if (other.starts < claim.ends && other.ends > claim.starts) {
      const [o, r] = k.split("\u0000") as [string, string];
      return { object: o, id: r, starts: other.starts, ends: other.ends };
    }
  }
  return null;
}

/** A record's title, for naming it in an answer. */
async function titleOf(
  ctx: HandlerContext,
  objectName: string,
  id: string,
): Promise<string | null> {
  const object = getObject(objectName);
  const table = objectTableOf(objectName);
  const column = object?.fields.find((f) => f.name === object.titleField)?.column;
  if (!table || !column) return null;
  const row = await (ctx.db as AnyDb)
    .selectFrom(table)
    .select(`${column} as title`)
    .where("id", "=", id)
    .executeTakeFirst();
  return text(row?.title);
}

async function nameOf(ctx: HandlerContext, account: string): Promise<string> {
  const row = await ctx.db
    .selectFrom("core_user")
    .select(["name", "email"])
    .where("id", "=", account)
    .executeTakeFirst();
  return row?.name || row?.email || "This person";
}

/**
 * A shift's title as anyone may be told it: its own, or, for a shift whose title may name a client
 * (`staffed.private`, ADR 0761), its kind's (the service), whoever is answered.
 */
async function openTitleOf(
  ctx: HandlerContext,
  objectName: string,
  id: string,
): Promise<string | null> {
  const object = getObject(objectName);
  const def = object?.staffed;
  if (!object || !def?.private) return titleOf(ctx, objectName, id);
  const table = objectTableOf(objectName);
  const column = object.fields.find((f) => f.name === def.kind)?.column;
  const kindObject = kindObjectOf(object);
  if (!table || !column || !kindObject) return null;
  const row = (await (ctx.db as AnyDb)
    .selectFrom(table)
    .select(`${column} as kind`)
    .where("id", "=", id)
    .executeTakeFirst()) as { kind?: unknown } | undefined;
  const kind = text(row?.kind);
  return kind ? titleOf(ctx, kindObject, kind) : null;
}

/** The other shift, as an answer names it (a private one by its kind, ADR 0761). */
export async function described(ctx: HandlerContext, clash: Clash) {
  const label = getObject(clash.object)?.label ?? "shift";
  const title = await openTitleOf(ctx, clash.object, clash.id);
  return {
    object: clash.object,
    id: clash.id,
    title: title ?? label,
    startsAt: iso(clash.starts),
    endsAt: iso(clash.ends),
  };
}

/** The refusal of a write that would put one account on two overlapping shifts. */
export async function doubleBooked(
  ctx: HandlerContext,
  object: string,
  id: string | null,
  claim: Claim,
  clash: Clash,
): Promise<ConflictError> {
  const other = await described(ctx, clash);
  const name = await nameOf(ctx, claim.account);
  const when = await whenOf(ctx, clash.starts, null);
  return new ConflictError(
    `${name} is already on another shift at that time: ${other.title}, ${when}. Nothing was changed.`,
    {
      rule: "double_booked",
      account: claim.account,
      shift: { object, id },
      other,
    },
  );
}

// --- Who may say who works (the review of PR #284, ADR 0626) ---------------------------------------

/** What a refusal calls a shift: the record its times follow (a class), else the object itself. */
function shiftNoun(object: ObjectDefinition): string {
  const follows = object.staffed?.timesFromObject;
  return (getObject(follows ?? object.name) ?? object).label.toLowerCase();
}

/**
 * The fields of `object` that say who works shifts: a staffed object's person; a series' field that
 * is some staffed object's pattern (its regular person); and a holder's account (a coach profile's
 * user, which puts that account on every shift naming the profile), the last only once it exists.
 */
function rosterFields(object: ObjectDefinition, creating: boolean): string[] {
  const fields: string[] = [];
  // A shift booked at free times (an appointment, `staffed.open`) is booked, not rostered: whoever
  // may write it names its provider, the warnings and the claim deciding the rest (ADR 0764).
  if (object.staffed && !object.staffed.open) fields.push(object.staffed.who.field);
  for (const o of listObjects()) {
    const def = o.staffed;
    if (!def) continue;
    const link = def.pattern ? o.fields.find((f) => f.name === def.pattern?.link) : undefined;
    if (def.pattern && link?.options?.to === object.name) fields.push(def.pattern.who);
    if (!creating && def.who.account && def.who.object === object.name) {
      fields.push(def.who.account);
    }
  }
  return [...new Set(fields)];
}

/**
 * The fields of a kind object (a class type) holding a staffed object's set-up and pack-down
 * minutes (`staffed.payBefore`, `payAfter`): its own field, or one the staffed object's extension
 * adds to it (`bookings.rosterBeforeMinutes`). They change what pay totals (ADR 0627).
 */
export function payMinuteFields(object: ObjectDefinition): string[] {
  const out: string[] = [];
  for (const o of listObjects()) {
    const def = o.staffed;
    if (!def || kindObjectOf(o) !== object.name) continue;
    const ext = o.name.split(".")[0];
    for (const path of [def.payBefore, def.payAfter]) {
      const local = path?.field.split(".")[1];
      if (!local) continue;
      const field =
        object.fields.find((f) => f.name === local) ??
        object.fields.find((f) => f.name === `${ext}.${local}`);
      if (field) out.push(field.name);
    }
  }
  return [...new Set(out)];
}

/**
 * Whether a write of `object` moves a shift that has started (or moves one to before `now`): before
 * a lock, only rosterers change a started shift's times (the owner's decision of 2026-11-24).
 */
function movesStartedShift(
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  now: string,
): boolean {
  const def = object.staffed;
  if (!def || before === null) return false;
  const moved = [def.starts, def.ends].some(
    (f) => Object.hasOwn(after, f) && !sameJson(before[f], after[f]),
  );
  if (!moved) return false;
  const at = Date.parse(now);
  const old = Date.parse(String(before[def.starts] ?? ""));
  const next = Date.parse(String(after[def.starts] ?? before[def.starts] ?? ""));
  return (Number.isFinite(old) && old <= at) || (Number.isFinite(next) && next <= at);
}

/**
 * A caller's write that sets or changes who works a shift, a pattern's person or a holder's account
 * is a rosterer's (the owner's decision of 2026-11-24: a class's coach included), by every path that writes a record (create, update, createMany, import, a
 * version restored, a series changed): refused otherwise, where a pack declares who rosters. The
 * host's own writes (a take, a series' generation, a leaver taken off) are not the caller's.
 * Creating a shift or a pattern with nobody on it stays open to whoever may write the object.
 */
export async function assertRosterWrite(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  by: Mover | undefined,
): Promise<void> {
  if (by === "host" || batchOf(ctx).taking) return;
  // A customer booking a shift that is booked at free times names its provider: the customer's
  // check decides that (a qualified provider, free then, ADR 0763), not who rosters.
  if (by === "customer" && object.staffed?.open?.customer) return;
  const changes = (fields: readonly string[]) =>
    fields.filter((f) =>
      before === null
        ? after[f] !== undefined && after[f] !== null && after[f] !== ""
        : Object.hasOwn(after, f) && !sameJson(before[f], after[f]),
    );
  if (changes(rosterFields(object, before === null)).length) {
    await assertMayRoster(ctx, `say who works a ${shiftNoun(object)}`);
  }
  // A booked shift's provider is booked, not rostered (ADR 0764), only while it is still to come:
  // who worked one that has started, or a past one made now, is counted for pay, a rosterer's.
  const open = object.staffed?.open ? object.staffed : null;
  if (open && changes([open.who.field]).length) {
    const at = Date.parse(ctx.now);
    const startOf = (values: Record<string, unknown> | null) =>
      values ? Date.parse(String(values[open.starts] ?? "")) : Number.NaN;
    const started = (values: Record<string, unknown> | null) => {
      const s = startOf(values);
      return !Number.isFinite(s) || s <= at;
    };
    if (before === null ? started(after) : started(before) || started({ ...before, ...after })) {
      await assertMayRoster(
        ctx,
        `say who gave a ${object.label.toLowerCase()} that has started or is over`,
      );
    }
  }
  // What pay is totalled from, before a lock (the review of PR #287, ADR 0627): a kind's set-up
  // and pack-down minutes, and the times of a shift that has started (a future one stays open to
  // whoever may write it).
  if (changes(payMinuteFields(object)).length) {
    await assertMayRoster(ctx, "change the set-up and pack-down minutes pay counts");
  }
  // Which checklist staff tick off on a kind of work (a duty's `checklist`, ADR 0650, the review of
  // PR #298): whoever oversees it (ADR 0861: a rosterer, where the declaration names no
  // `oversees`), or a member could make a checklist disappear before it is missed.
  if (changes(checklistTemplateFields(object)).length) {
    await assertOversees(
      ctx,
      checklistDeclarersOf(object.name),
      "change which checklist is ticked off",
    );
  }
  // ...and so is moving a record to another holder of a checklist, or off one (a shift's duty).
  if (before !== null) {
    for (const via of checklistViaFields(object)) {
      if (!changes([via.field]).length) continue;
      if (await holdersCarryChecklist(ctx.db, via.holder, [before[via.field], after[via.field]])) {
        await assertOversees(ctx, [object.name], "change which checklist is ticked off");
      }
    }
  }
  if (movesStartedShift(object, before, after, ctx.now)) {
    await assertMayRoster(ctx, `change the times of a ${shiftNoun(object)} that has started`);
  }
}

/**
 * A record restored from the Trash that says who works shifts (a shift with its person, a series
 * with its regular person, which the series then generates from): the caller's to say (ADR 0626).
 */
export async function assertRosterRestore(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<void> {
  if (await namesSomeoneById(ctx.db as AnyDb, object, id)) {
    await assertMayRoster(ctx, `restore a ${shiftNoun(object)} with someone on it`);
  }
}

/**
 * Whether `object`'s record `id`, as stored (in the Trash or not), says who works shifts: a
 * shift's person, a series' regular person (for an approval of its restore, issue #285).
 */
export async function namesSomeoneById(
  db: AnyDb,
  object: ObjectDefinition,
  id: string,
): Promise<boolean> {
  const fields = rosterFields(object, true);
  const table = objectTableOf(object.name);
  if (!fields.length || !table) return false;
  const columns = fields
    .map((f) => object.fields.find((x) => x.name === f)?.column)
    .filter((c): c is string => !!c);
  if (!columns.length) return false;
  const row = (await db
    .selectFrom(table)
    .select(columns.map((c, i) => `${c} as f${i}`))
    .where("id", "=", id)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  return !!row && columns.some((_, i) => text(row[`f${i}`]) !== null);
}

/** Whether `values` (a write of `object`) would set who works shifts: for an approval (ADR 0626). */
export function setsRosterFields(object: ObjectDefinition, values: Record<string, unknown>) {
  return [
    ...rosterFields(object, false),
    ...payMinuteFields(object),
    // A checklist whose declaration names who oversees it is theirs, not the rosterers' (ADR 0861).
    ...(checklistDeclarersOf(object.name).some((o) => overseesOf(o) === null)
      ? checklistTemplateFields(object)
      : []),
    ...(overseesOf(object.name) === null ? checklistViaFields(object).map((v) => v.field) : []),
  ].some((f) => Object.hasOwn(values, f));
}

/**
 * Whether an update of `object`'s record `id` with `values` moves a shift that has started (for
 * an approval: a rosterer's to approve, ADR 0627). Reads the record as it is.
 */
export async function movesStartedShiftById(
  db: AnyDb,
  object: ObjectDefinition,
  id: string,
  values: Record<string, unknown>,
  now: string,
): Promise<boolean> {
  const def = object.staffed;
  const table = objectTableOf(object.name);
  const column = (f: string) => object.fields.find((x) => x.name === f)?.column;
  const startsCol = def ? column(def.starts) : undefined;
  const endsCol = def ? column(def.ends) : undefined;
  if (!def || !table || !startsCol || !endsCol) return false;
  if (!Object.hasOwn(values, def.starts) && !Object.hasOwn(values, def.ends)) return false;
  const row = (await db
    .selectFrom(table)
    .select([`${startsCol} as starts`, `${endsCol} as ends`])
    .where("id", "=", id)
    .executeTakeFirst()) as { starts?: unknown; ends?: unknown } | undefined;
  return movesStartedShift(
    object,
    { [def.starts]: row?.starts ?? null, [def.ends]: row?.ends ?? null },
    values,
    now,
  );
}

/** Notes a claim written (or released, null) by this batch, for the batch's later reads. */
export function noteClaim(
  ctx: { write: object },
  object: string,
  id: string,
  claim: Claim | null,
): void {
  batchOf(ctx).claims.set(key(object, id), claim);
}

// --- Writes (operations/record.ts and recurring call these) --------------------------------------

/**
 * A staffed record written (created, updated, restored): refused as `double_booked` when its claim
 * would overlap another of its account's, naming the other shift; otherwise the claim is noted for
 * the batch and the write's warnings worked out. `before` is null for a create or a restore. The
 * trigger makes the claim itself, and refuses a race this read cannot see.
 */
export async function staffedWritten(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
  options: {
    /** Who writes: the host's own writes (a series' generation and changes) tell nobody. */
    by?: Mover | undefined;
    /** A restore from the Trash: checked, and tells nobody. */
    restore?: boolean;
  } = {},
): Promise<void> {
  if (!object.staffed) return;
  const shift = (await shiftOf(ctx, object, after)) as Shift;
  // A live shift ends after it starts (the trigger refuses it too): one that does not would claim
  // nothing, and could sit inside another of its person's shifts.
  if (shift.live && shift.starts !== null && shift.ends !== null && shift.ends <= shift.starts) {
    const field = object.staffed.ends;
    throw new ValidationError(
      `${object.label}: ${object.fields.find((f) => f.name === field)?.label ?? field} must be after its start`,
      { field, rule: "staffed_time" },
    );
  }
  // A shift that requires an account, with a person holding none, has not ended (ADR 0760): it
  // would escape the claim (the trigger refuses it too). Nobody on it is allowed.
  if (
    object.staffed.account === "required" &&
    shift.live &&
    shift.covered &&
    !shift.account &&
    (shift.ends === null || shift.ends > Math.floor(Date.parse(ctx.now) / 1000))
  ) {
    const field = object.staffed.who.field;
    throw new ValidationError(
      `${object.label}: ${object.fields.find((f) => f.name === field)?.label ?? field} must be someone with an account`,
      { field, rule: "staffed_account" },
    );
  }
  const claim = claimOf(shift);
  if (claim) {
    const clash = await clashWith(ctx, object.name, id, claim);
    if (clash) throw await doubleBooked(ctx, object.name, id, claim, clash);
  }
  noteClaim(ctx, object.name, id, claim);
  // What this shift's person lacks for it (ADR 2460): refused when the business says so, unless
  // they were on it lacking the same before.
  const gaps =
    shift.live && changesStaffing(object, before, after)
      ? await shiftGaps(ctx, object, after, shift)
      : [];
  if (gaps.length) await assertCertified(ctx, object, before, shift, gaps);
  // A customer's or the public's booking of a shift booked at free times (ADR 0763) is answered
  // with no staff warnings, and tells the roster nobody: a booked shift is never offered, and
  // its provider hears from the pack's own messages.
  const outside = callerOf(ctx).kind !== "staff" && object.staffed.open !== undefined;
  const changes = changesStaffing(object, before, after);
  const warnings =
    changes && !outside ? await warningsFor(ctx, object, id, shift, after, gaps) : [];
  batchOf(ctx).warnings.set(key(object.name, id), warnings);
  // Its open offer and who is told (ADRs 0623 and 0624), in this write's batch.
  if (changes && !options.restore && !outside) {
    const now = Math.floor(Date.parse(ctx.now) / 1000);
    await shiftWritten(ctx, {
      object,
      id,
      before,
      after,
      beforeShift: before ? await shiftOf(ctx, object, before) : null,
      shift,
      by: options.by,
      taking: batchOf(ctx).taking,
      // Only an uncovered shift asks (the window is the Rostering pack's setting, ADR 0626).
      inWindow:
        !shift.covered &&
        shift.starts !== null &&
        shift.starts >= now &&
        shift.starts < now + (await rosterNumbers(ctx.db)).uncoveredDays * 86_400,
    });
  }
}

/**
 * Refuses a write that puts somebody on work a certificate they lack is needed for, when the
 * business says it can't be done (ADR 2460). Never for a shift that has ended (a record of who
 * worked it is corrected as it was), and never for what they already lacked on this shift: a class
 * they were on keeps them, and is listed for a stand-in. Only whoever rosters, and the person,
 * learn which certificate and when it ends, and only at the screen: an assistant acting for them
 * learns that one is lacked, and the audit log keeps no more than anyone else is told.
 */
async function assertCertified(
  ctx: HandlerContext,
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  shift: Shift,
  gaps: readonly CertificateGap[],
): Promise<void> {
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  if (shift.ends !== null && shift.ends <= now) return;
  if (!(await certificatesBlock(ctx.db))) return;
  const was = before ? await shiftOf(ctx, object, before) : null;
  const had =
    before && was?.live && was.account === shift.account
      ? new Set((await shiftGaps(ctx, object, before, was)).map((g) => g.id))
      : new Set<string>();
  const added = gaps.filter((g) => !had.has(g.id));
  if (!added.length || !shift.account) return;
  // A customer or a visitor books a time, never a certificate: the answer free times give.
  if (callerOf(ctx).kind !== "staff") {
    throw new ConflictError(
      "That time is not free. Nothing was changed: choose another free time.",
      { rule: "not_free_time" },
    );
  }
  const name = await nameOf(ctx, shift.account);
  const label = object.label.toLowerCase();
  const mayKnow = actingAccount(ctx) === shift.account || (await mayRoster(ctx));
  const refused = `${name} can't be put on this ${label}.`;
  const bare = { rule: "certificate", account: shift.account };
  const ask = `${refused} Ask whoever rosters.`;
  if (!mayKnow) throw new ConflictError(ask, bare);
  const why = (await gapLines(ctx, name, added)).join(" ");
  if (!isStaffPersonsCall(ctx)) throw new ConflictError(`${refused} ${why}`, bare);
  throw new ConflictError(`${refused} ${why}`, {
    ...bare,
    certificates: added.map((g) => g.id),
    logged: { message: ask, details: bare },
  });
}

/**
 * A staffed record sent to the Trash (or removed): it claims nothing now, its open offer is
 * cancelled, and its person is told.
 */
export async function staffedReleased(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<void> {
  if (!object.staffed) return;
  noteClaim(ctx, object.name, id, null);
  const values = await storedShiftValues(ctx, object, id, true);
  // A series no longer making that date removes it as the host: its person hears too, in the one
  // summary of the series' change (ADR 0624).
  await shiftRemoved(ctx, object, id, values, values ? await shiftOf(ctx, object, values) : null);
}

/** The stored values a staffed record's claim reads, in or out of the Trash (a restore). */
async function storedShiftValues(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  described = false,
): Promise<Record<string, unknown> | null> {
  return (await storedShift(ctx, object, id, described))?.values ?? null;
}

/** `storedShiftValues`, and whether the record is in the Trash, in one read. */
async function storedShift(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  described: boolean,
): Promise<{ values: Record<string, unknown>; deleted: boolean } | null> {
  const def = object.staffed;
  const table = objectTableOf(object.name);
  if (!def || !table) return null;
  const fields = [
    ...new Set(
      [
        def.who.field,
        def.starts,
        def.ends,
        def.kind,
        object.states?.field,
        ...(described ? [object.titleField, def.zone] : []),
      ].filter((f): f is string => typeof f === "string"),
    ),
  ];
  const columns = fields.map((f) => object.fields.find((x) => x.name === f)?.column);
  if (columns.some((c) => !c)) return null;
  const row = (await (ctx.db as AnyDb)
    .selectFrom(table)
    .select([...columns.map((c, i) => `${c} as f${i}`), "deleted_at"])
    .where("id", "=", id)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    values: Object.fromEntries(fields.map((f, i) => [f, row[`f${i}`] ?? null])),
    deleted: Boolean(row.deleted_at),
  };
}

/** A staffed record restored from the Trash: refused as `double_booked` if its time is taken. */
export async function staffedRestored(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<void> {
  if (!object.staffed) return;
  const values = await storedShiftValues(ctx, object, id);
  if (values) await staffedWritten(ctx, object, id, null, values, { restore: true });
}

// --- Times that follow (stage 39 step 2, ADR 0751) ----------------------------------------------

/** At most this many shifts follow one record's times (a visit's crew), read before it moves. */
export const TIMES_FOLLOWERS_MAX = 25;

/**
 * The fields of a shift whose times follow a record (`staffed.timesFrom`) that the host copies from
 * it: its start, end, zone and kind. Nobody else writes them, the declaring pack's code included.
 */
export function followedTimeFields(object: ObjectDefinition): ReadonlySet<string> {
  const def = object.staffed;
  if (!def?.timesFrom) return new Set();
  return new Set(
    [def.starts, def.ends, def.zone, def.kind].filter((f): f is string => typeof f === "string"),
  );
}

/**
 * The values a shift whose times follow a record takes from the record its `values` name (ADR
 * 0751), as that record holds them (in or out of the Trash), or nothing when they name none.
 */
export async function timesFollowed(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const def = object.staffed;
  const parent = def?.timesFromObject ? getObject(def.timesFromObject) : undefined;
  const table = parent ? objectTableOf(parent.name) : undefined;
  const id = def?.timesFrom ? text(values[def.timesFrom]) : null;
  if (!parent || !table || id === null) return {};
  const fields = [...followedTimeFields(object)];
  const columns = fields.map((f) => parent.fields.find((x) => x.name === f)?.column);
  if (columns.some((c) => !c)) return {};
  const row = (await (ctx.db as AnyDb)
    .selectFrom(table)
    .select(columns.map((c, i) => `${c} as f${i}`))
    .where("id", "=", id)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  if (!row) return {};
  return Object.fromEntries(fields.map((f, i) => [f, row[`f${i}`] ?? null]));
}

/**
 * A shift whose times follow a record, made or pointed at one (ADR 0751): refused when that record
 * already has TIMES_FOLLOWERS_MAX shifts of this object following it, so no record gets into a
 * state whose time cannot change (the review of PR #419).
 */
export async function assertFollowerRoom(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string | null,
  values: Record<string, unknown>,
): Promise<void> {
  const def = object.staffed;
  const parent = def?.timesFrom ? text(values[def.timesFrom]) : null;
  const table = objectTableOf(object.name);
  const link = object.fields.find((f) => f.name === def?.timesFrom)?.column;
  if (!def || parent === null || !table || !link) return;
  let query = (ctx.db as AnyDb)
    .selectFrom(table)
    .select("id")
    .where(link, "=", parent)
    .where("deleted_at", "is", null);
  if (id !== null) query = query.where("id", "!=", id);
  const rows = await query.limit(TIMES_FOLLOWERS_MAX).execute();
  if (rows.length >= TIMES_FOLLOWERS_MAX) {
    const parentLabel = def.timesFromObject
      ? (getObject(def.timesFromObject)?.label ?? "This record")
      : "This record";
    throw new ConflictError(
      `${parentLabel} already has ${TIMES_FOLLOWERS_MAX} ${(object.plural ?? "shifts").toLowerCase()}, the most whose times can follow it`,
      { rule: "times_follow_too_many", object: object.name },
    );
  }
}

/**
 * A record that shifts follow the times of (a visit) written with other times, a zone or a kind
 * (ADR 0751). The triggers copy them onto every shift naming it in the record's own statement;
 * this reads first, for each shift not in the Trash, what that copy does: a move that would put
 * one person on two overlapping shifts is refused whole, naming them (`double_booked`); a shift
 * that has started is moved only by someone who rosters, as its own times would be; each shift's
 * warnings join the record's answer, and its person is told, as for a shift moved by hand. More
 * than TIMES_FOLLOWERS_MAX shifts following one record refuses the write.
 */
export async function followersMoved(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  by: Mover,
  /** The state this write moves the record into, when it moves: its cascade runs in the batch. */
  movedTo?: string,
): Promise<ReadonlySet<string>> {
  // The fields to write after this write's cascade: shifts it takes out of their live states would
  // otherwise take the new time, and claim it, before the cascade moves them.
  const afterCascade = new Set<string>();
  for (const follower of listObjects()) {
    const def = follower.staffed;
    if (!def?.timesFrom || def.timesFromObject !== object.name) continue;
    const fields = [...followedTimeFields(follower)];
    if (fields.every((f) => sameJson(before[f], after[f]))) continue;
    const table = objectTableOf(follower.name);
    const link = follower.fields.find((f) => f.name === def.timesFrom)?.column;
    if (!table || !link) continue;
    const rows = (await (ctx.db as AnyDb)
      .selectFrom(table)
      .select("id")
      .where(link, "=", id)
      .where("deleted_at", "is", null)
      .orderBy("id")
      .limit(TIMES_FOLLOWERS_MAX + 1)
      .execute()) as { id: string }[];
    if (rows.length > TIMES_FOLLOWERS_MAX) {
      throw new ConflictError(
        `${object.label} has more than ${TIMES_FOLLOWERS_MAX} ${(follower.plural ?? "shifts").toLowerCase()} whose times follow it: remove some before changing its time`,
        { rule: "times_follow_too_many", object: follower.name },
      );
    }
    const copied = Object.fromEntries(fields.map((f) => [f, after[f] ?? null]));
    // The state cascade of this same write (ADR 0507): a shift it moves out of its live states
    // claims nothing at the new time, and its own move tells its person (the review of PR #419).
    const follows = follower.states?.follows;
    const cascade =
      movedTo && follows && follows.relation === def.timesFrom ? follows.when[movedTo] : undefined;
    const warnings: StaffWarning[] = [];
    for (const row of rows) {
      const values = await storedShiftValues(ctx, follower, row.id, true);
      if (!values) continue;
      const next = { ...values, ...copied };
      const stateField = follower.states?.field;
      const state = stateField ? values[stateField] : undefined;
      if (cascade && stateField && typeof state === "string" && follows?.from.includes(state)) {
        if (!def.live.includes(cascade)) {
          for (const f of fields) if (!sameJson(before[f], after[f])) afterCascade.add(f);
          continue;
        }
        next[stateField] = cascade;
      }
      // Every rule a write of the shift's own fields meets (ADR 0626): a started shift's times, the
      // checklist its kind carries, and whatever is added there later (the review of PR #419).
      await assertRosterWrite(ctx, follower, values, next, by);
      await staffedWritten(ctx, follower, row.id, values, next, { by });
      warnings.push(...warningsOf(ctx, follower.name, row.id));
    }
    if (warnings.length) {
      const k = key(object.name, id);
      const batch = batchOf(ctx).warnings;
      batch.set(k, [...(batch.get(k) ?? []), ...warnings]);
    }
  }
  return afterCascade;
}

/** A shift as stored, with what it is and whether it is in the Trash (the offers read it). */
export interface StoredShift {
  object: ObjectDefinition;
  id: string;
  values: Record<string, unknown>;
  shift: Shift;
  deleted: boolean;
}

/** A staffed record's shift as stored now, or null when there is no such record. */
export async function loadShift(
  ctx: HandlerContext,
  objectName: string,
  id: string,
): Promise<StoredShift | null> {
  const object = getObject(objectName);
  if (!object?.staffed) return null;
  const stored = await storedShift(ctx, object, id, true);
  if (!stored) return null;
  return {
    object,
    id,
    values: stored.values,
    shift: (await shiftOf(ctx, object, stored.values)) as Shift,
    deleted: stored.deleted,
  };
}

/** The value of a shift's person field that puts `account` on it, or null (no profile for it). */
export async function personValueFor(
  ctx: HandlerContext,
  object: ObjectDefinition,
  account: string,
): Promise<string | null> {
  const def = object.staffed;
  if (!def) return null;
  if (!def.who.account) return account;
  const holder = def.who.object ? getObject(def.who.object) : undefined;
  const table = holder ? objectTableOf(holder.name) : undefined;
  const column = holder?.fields.find((f) => f.name === def.who.account)?.column;
  if (!table || !column) return null;
  const row = (await (ctx.db as AnyDb)
    .selectFrom(table)
    .select("id")
    .where(column, "=", account)
    .where("deleted_at", "is", null)
    .orderBy("id")
    .executeTakeFirst()) as { id: string } | undefined;
  return row?.id ?? null;
}

/** The tables and columns of a staffed object as installed (the triggers' SQL reads them). */
function tablesOf(object: ObjectDefinition): StaffedTables | null {
  const def = object.staffed;
  const table = objectTableOf(object.name);
  const column = (name: string | undefined) =>
    name ? object.fields.find((f) => f.name === name)?.column : undefined;
  const who = column(def?.who.field);
  const starts = column(def?.starts);
  const ends = column(def?.ends);
  const state = column(object.states?.field);
  if (!def || !table || !who || !starts || !ends || !state) return null;
  let account: StaffedTables["account"];
  if (def.who.account) {
    const holder = def.who.object ? getObject(def.who.object) : undefined;
    const holderTable = holder ? objectTableOf(holder.name) : undefined;
    const holderColumn = holder?.fields.find((f) => f.name === def.who.account)?.column;
    if (!holderTable || !holderColumn) return null;
    account = { table: holderTable, column: holderColumn };
  }
  let margins: StaffedTables["margins"];
  if (def.claimBefore || def.claimAfter) {
    const kindObject = kindObjectOf(object);
    const target = kindObject ? getObject(kindObject) : undefined;
    const kindTable = kindObject ? objectTableOf(kindObject) : undefined;
    const kind = column(def.kind);
    const minutes = (path: { field: string } | undefined) => {
      const local = path?.field.split(".")[1];
      return local ? target?.fields.find((f) => f.name === local)?.column : undefined;
    };
    if (!kindTable || !kind) return null;
    margins = {
      kind,
      table: kindTable,
      before: minutes(def.claimBefore),
      after: minutes(def.claimAfter),
    };
  }
  return {
    object: object.name,
    table,
    who,
    account,
    starts,
    ends,
    state,
    live: def.live,
    ...(margins ? { margins } : {}),
  };
}

/**
 * A record that holds the account of other objects' shifts (a coach profile) written: a new
 * account takes over every live shift that names it, past ones included. Checked set-based, in at
 * most three reads however many shifts the profile has (ADR 0621): its shifts against the new
 * account's other claims, then its shifts against each other (they claimed nobody's time while the
 * profile had no account). The trigger on the profile writes the claims, and refuses a race.
 */
export async function holderWritten(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): Promise<void> {
  for (const staffed of listObjects()) {
    const def = staffed.staffed;
    if (!def?.who.account || def.who.object !== object.name) continue;
    if (sameJson(before[def.who.account], after[def.who.account])) continue;
    const account = text(after[def.who.account]);
    const t = tablesOf(staffed);
    if (!t) continue;
    // Its shifts are someone else's now: their open offers were the old person's to make, so they
    // are cancelled, at commit (an offer made meanwhile too), and their offerers told (ADR 0623).
    await holderOffersCancelled(ctx, staffed, t, id);
    if (!account) {
      // A profile on shifts that require an account, not yet ended, keeps one (ADR 0760): a
      // person gives those shifts to someone else first (the trigger refuses it too).
      if (def.account === "required") await assertNoRequiredShifts(ctx, object, staffed, t, id);
      continue;
    }
    const mine = selectClaims({ ...t, pg: true }, `r.${t.who} = ${literal(id)}`, literal(account));
    const outside = await sql
      .raw<{
        shift: string;
        object_type: string;
        record_id: string;
        starts: number;
        ends: number;
        s_starts: number;
        s_ends: number;
      }>(
        `WITH s AS MATERIALIZED (${mine}) SELECT s.record_id AS shift, s.starts AS s_starts, ` +
          "s.ends AS s_ends, c.object_type, c.record_id, c.starts + c.margin_before AS starts, " +
          "c.ends - c.margin_after AS ends FROM s " +
          "JOIN core_staff_time c ON c.account_id = s.account_id AND c.ends > s.starts " +
          "AND c.starts < s.ends AND NOT (c.object_type = s.object_type AND c.record_id = s.record_id) " +
          "ORDER BY s.starts LIMIT 1",
      )
      .execute(ctx.db);
    const hit = outside.rows[0];
    if (hit) {
      throw await doubleBooked(
        ctx,
        staffed.name,
        hit.shift,
        { account, starts: hit.s_starts, ends: hit.s_ends },
        { object: hit.object_type, id: hit.record_id, starts: hit.starts, ends: hit.ends },
      );
    }
    const inside = await sql
      .raw<{
        a: string;
        a_starts: number;
        a_ends: number;
        b: string;
        b_starts: number;
        b_ends: number;
      }>(
        `WITH s AS MATERIALIZED (${mine}), ` +
          "w AS (SELECT s.*, MAX(ends) OVER (ORDER BY starts, record_id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS prev_end FROM s), " +
          "f AS (SELECT * FROM w WHERE prev_end > starts ORDER BY starts LIMIT 1) " +
          "SELECT f.record_id AS a, f.starts AS a_starts, f.ends AS a_ends, b.record_id AS b, " +
          "b.starts + b.margin_before AS b_starts, b.ends - b.margin_after AS b_ends " +
          "FROM f JOIN s b ON b.ends > f.starts " +
          "AND b.starts <= f.starts AND b.record_id != f.record_id ORDER BY b.starts LIMIT 1",
      )
      .execute(ctx.db);
    const pair = inside.rows[0];
    if (pair) {
      throw await doubleBooked(
        ctx,
        staffed.name,
        pair.a,
        { account, starts: pair.a_starts, ends: pair.a_ends },
        { object: staffed.name, id: pair.b, starts: pair.b_starts, ends: pair.b_ends },
      );
    }
  }
}

/** The open offers of the shifts a holder (a coach profile) names, cancelled with its account. */
async function holderOffersCancelled(
  ctx: HandlerContext,
  staffed: ObjectDefinition,
  t: StaffedTables,
  holderId: string,
): Promise<void> {
  const why = "The shift's staff profile was given to another account, so the offer was cancelled.";
  const shifts = `SELECT r.id FROM ${t.table} r WHERE r.${t.who} = ${literal(holderId)}`;
  ctx.write(
    CompiledQuery.raw(
      `UPDATE core_staff_offer SET state = 'cancelled', ended_at = ?, ended_by = ?, why = ? WHERE state = 'open' AND object_type = ? AND record_id IN (${shifts})`,
      [ctx.now, actingAccount(ctx), why, staffed.name],
    ),
  );
  const open = await sql
    .raw<{ from_account: string | null; made_by: string; record_id: string }>(
      `SELECT from_account, made_by, record_id FROM core_staff_offer WHERE state = 'open' AND object_type = ${literal(staffed.name)} AND record_id IN (${shifts}) LIMIT 50`,
    )
    .execute(ctx.db);
  for (const offer of open.rows) {
    await queueNotice(ctx, {
      to: [offer.from_account ?? offer.made_by],
      title: "Your offer was cancelled",
      body: why,
      link: shiftLink(staffed.name, offer.record_id),
    });
  }
}

/**
 * Refuses leaving a profile with no account while a live shift of `staffed` that requires one and
 * has not ended names it (ADR 0760), answering how many.
 */
async function assertNoRequiredShifts(
  ctx: HandlerContext,
  holder: ObjectDefinition,
  staffed: ObjectDefinition,
  t: StaffedTables,
  id: string,
): Promise<void> {
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  const row = await sql
    .raw<{ n: number }>(
      `SELECT count(*) AS n FROM ${t.table} r WHERE r.${t.who} = ${literal(id)} ` +
        `AND r.deleted_at IS NULL AND r.${t.state} IN (${t.live.map(literal).join(", ")}) ` +
        `AND (${epochSeconds(`r.${t.ends}`)} IS NULL OR ${epochSeconds(`r.${t.ends}`)} > ${now})`,
    )
    .execute(ctx.db);
  const n = Number(row.rows[0]?.n ?? 0);
  if (n > 0) {
    throw new ConflictError(
      `${holder.label} is on ${n} ${(staffed.plural ?? "shifts").toLowerCase()} that need someone with an account and have not ended. Give them to someone else before taking its account away.`,
      { rule: "staffed_account", object: staffed.name, count: n },
    );
  }
}

/**
 * A record holding the account of other objects' shifts (a coach profile) sent to the Trash: refused
 * while a live shift that has not ended names it (ADR 0621), answering how many, so a person
 * reassigns those or leaves them with nobody first. With only past shifts it may go; their claims
 * stay (they were worked).
 */
export async function assertHolderTrashable(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
): Promise<void> {
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  for (const staffed of listObjects()) {
    const def = staffed.staffed;
    if (!def?.who.account || def.who.object !== object.name) continue;
    const t = tablesOf(staffed);
    if (!t) continue;
    const row = await sql
      .raw<{ n: number }>(
        `SELECT count(*) AS n FROM ${t.table} r WHERE r.${t.who} = ${literal(id)} ` +
          `AND r.deleted_at IS NULL AND r.${t.state} IN (${t.live.map(literal).join(", ")}) ` +
          `AND (${epochSeconds(`r.${t.ends}`)} IS NULL OR ${epochSeconds(`r.${t.ends}`)} > ${now})`,
      )
      .execute(ctx.db);
    const n = Number(row.rows[0]?.n ?? 0);
    if (n > 0) {
      throw new ConflictError(
        `${object.label} is on ${n} ${(staffed.plural ?? "shifts").toLowerCase()} that have not ended. Give them to someone else, or leave them with nobody, before deleting it.`,
        { rule: "staffed_holder", object: staffed.name, count: n },
      );
    }
  }
}

/**
 * The clash a record a series is about to make would have (ADR 0621): the host's generation never
 * fails on one. Returns the clash, or null; the caller makes the record uncovered instead.
 */
export async function generationClash(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<Clash | null> {
  const claim = claimOf(await shiftOf(ctx, object, values));
  return claim ? clashWith(ctx, object.name, null, claim) : null;
}

/**
 * Whether the person a record's values name has a deactivated account (ADR 0624): the host's
 * generation makes such a date with nobody on it, whatever its series still names.
 */
export async function personDeactivated(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<boolean> {
  const shift = await shiftOf(ctx, object, values);
  if (!shift?.account) return false;
  const row = await ctx.db
    .selectFrom("core_user")
    .select("deactivated_at")
    .where("id", "=", shift.account)
    .executeTakeFirst();
  return Boolean(row?.deactivated_at);
}

/**
 * Whether the person a record's values name is a profile holding no account, on an object that
 * requires one (ADR 0760): the host's generation makes such a date with nobody on it rather than
 * fail (the review of PR #360), as for a leaver.
 */
export async function personWithoutAccount(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<boolean> {
  if (object.staffed?.account !== "required") return false;
  const shift = await shiftOf(ctx, object, values);
  return Boolean(shift?.covered && !shift.account);
}

/**
 * What the person a record's values name lacks for it (ADR 2460), when the business says that
 * stops them: the host's generation makes such a date with nobody on it, and says so.
 */
export async function generationGaps(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Record<string, unknown>,
): Promise<readonly CertificateGap[]> {
  const shift = await shiftOf(ctx, object, values);
  if (!shift?.account || !(await certificatesBlock(ctx.db))) return [];
  return shiftGaps(ctx, object, values, shift);
}

/** The rosterers are told a date was made with nobody on it for want of a certificate (ADR 2460). */
export async function certificateNotApplied(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  date: string,
  values: Record<string, unknown>,
  gaps: readonly CertificateGap[],
): Promise<void> {
  const account = (await shiftOf(ctx, object, values))?.account;
  const name = account ? await nameOf(ctx, account) : "Its regular person";
  const title = (object.titleField ? text(values[object.titleField]) : null) ?? object.label;
  const today = await todayOf(ctx);
  await queueNotice(ctx, {
    to: await rosterers(ctx.db),
    title: `A shift has nobody on it: ${title} on ${date}`,
    body: `${gaps.map((g) => gapWords(name, g, today)).join(" ")} So ${title} on ${date} was made with nobody on it.`,
    link: shiftLink(object.name, id),
    humanOnly: true,
  });
}

/**
 * A date the host's generation left with nobody on it because its pattern person was already on
 * another shift then (ADR 0621): the rosterers are told the date and why (ADR 0624).
 */
export async function patternNotApplied(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  date: string,
  values: Record<string, unknown>,
  clash: Clash,
): Promise<void> {
  const claim = claimOf(await shiftOf(ctx, object, values));
  const name = claim ? await nameOf(ctx, claim.account) : "Its regular person";
  const other = await described(ctx, clash);
  const title = (object.titleField ? text(values[object.titleField]) : null) ?? object.label;
  await queueNotice(ctx, {
    to: await rosterers(ctx.db),
    title: `A shift has nobody on it: ${title} on ${date}`,
    body: `${name} is already on ${other.title} at that time, so ${title} on ${date} was made with nobody on it.`,
    link: shiftLink(object.name, id),
  });
}

/** Tells the rosterers that somebody on a series every time could not be put on one of its dates. */
export async function alsoNotApplied(
  ctx: HandlerContext,
  object: ObjectDefinition,
  of: { object: string; id: string; title: string; date: string },
  values: Record<string, unknown>,
  clash: Clash | null,
): Promise<void> {
  const claim = claimOf(await shiftOf(ctx, object, values));
  const name = claim ? await nameOf(ctx, claim.account) : "Somebody on it every week";
  const why = clash
    ? `is already on ${(await described(ctx, clash)).title} at that time`
    : "cannot be on it";
  await queueNotice(ctx, {
    to: await rosterers(ctx.db),
    title: `One fewer on ${of.title} on ${of.date}`,
    body: `${name} is on it every week but ${why}, so ${of.title} on ${of.date} was made without them.`,
    link: shiftLink(of.object, of.id),
  });
}

/**
 * A series change's planned writes to its records (ADR 0621): refused whole when any would put its
 * person on two overlapping shifts, naming every such date, so the rosterer settles those first.
 * Each plan's claim is noted as it is checked, so two of the plans cannot pass each other.
 */
export async function assertPlansStaffFree(
  ctx: HandlerContext,
  object: ObjectDefinition,
  plans: readonly { id: string; date: string; after: Record<string, unknown> }[],
): Promise<void> {
  if (!object.staffed || !plans.length) return;
  const clashes: { date: string; id: string; other: Awaited<ReturnType<typeof described>> }[] = [];
  let account: string | null = null;
  for (const plan of plans) {
    const claim = claimOf(await shiftOf(ctx, object, plan.after));
    if (!claim) continue;
    const clash = await clashWith(ctx, object.name, plan.id, claim);
    if (clash) {
      account = claim.account;
      clashes.push({ date: plan.date, id: plan.id, other: await described(ctx, clash) });
      continue;
    }
    noteClaim(ctx, object.name, plan.id, claim);
  }
  if (!clashes.length) return;
  const name = account ? await nameOf(ctx, account) : "Someone";
  throw new ConflictError(
    `${name} would be on two shifts at once on ${clashes.map((c) => c.date).join(", ")}. Nothing was changed: settle those dates first.`,
    { rule: "double_booked", account, dates: clashes.map((c) => c.date), clashes },
  );
}

// --- Warnings (ADR 0622) --------------------------------------------------------------------------

/** Whether a write changes who works the shift, when, on what, or whether it is live. */
function changesStaffing(
  object: ObjectDefinition,
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): boolean {
  const def = object.staffed as StaffedDefinition;
  if (before === null) return true;
  const fields = [def.who.field, def.starts, def.ends, def.kind, object.states?.field];
  return fields.some((f) => f !== undefined && !sameJson(before[f], after[f]));
}

export { kindObjectOf } from "./kinds.ts";

/**
 * Whether `account` may do the kind of work `kind` names: a live kind record, and qualified. Not
 * strict (a write's warning), a business with no qualification at all for the kind's object is
 * not warned (ADR 0622); strict (a take, ADR 0623), only a qualification row counts.
 */
export async function qualified(
  ctx: HandlerContext,
  object: ObjectDefinition,
  account: string,
  kind: string,
  strict = false,
): Promise<boolean> {
  const def = object.staffed as StaffedDefinition;
  const kindObject = object.fields.find((f) => f.name === def.kind)?.options?.to;
  if (!kindObject) return false;
  const row = await ctx.db
    .selectFrom("core_staff_qualification")
    .select("kind_record")
    .where("account_id", "=", account)
    .where("kind_object", "=", kindObject)
    .where("kind_record", "=", kind)
    .executeTakeFirst();
  if (!row) {
    if (strict) return false;
    // A business that has not set qualifications up for this kind of work (no row at all for its
    // object) is not warned: nobody is marked, so the warning would say nothing (ADR 0622).
    const any = await ctx.db
      .selectFrom("core_staff_qualification")
      .select("kind_record")
      .where("kind_object", "=", kindObject)
      .limit(1)
      .executeTakeFirst();
    return !any;
  }
  // A kind record in the Trash, or gone, qualifies nobody (restored, its qualifications return).
  const target = getObject(kindObject);
  if (!target) return false;
  const live = await ctx.db
    .selectFrom(visibleSource(orgReader(ctx.db), target))
    .select("id")
    .where("id", "=", kind)
    .executeTakeFirst();
  return Boolean(live);
}

/** One of an account's unavailabilities overlapping `starts`..`ends` (unix seconds), or null. */
export async function awayOver(
  ctx: HandlerContext,
  account: string,
  starts: number,
  ends: number,
): Promise<{ id: string; kind: string } | null> {
  return awayAmong(await awayRowsFrom(ctx, account, starts), starts, ends);
}

/** One account's time off that can still overlap a span starting at `starts` or later. */
export async function awayRowsFrom(ctx: HandlerContext, account: string, starts: number) {
  // Only what can still overlap: one-off times ending after the shift starts, regular rules not
  // ended before its first local date (two days early, for any zone). Past leave is not read.
  const firstDate = addDaysToDate(iso(starts).slice(0, 10), -2);
  return ctx.db
    .selectFrom("core_staff_away")
    .selectAll()
    .where("account_id", "=", account)
    .where((eb) =>
      eb.or([
        eb.and([eb("kind", "!=", "regular"), eb("ends_at", ">", iso(starts))]),
        eb.and([
          eb("kind", "=", "regular"),
          eb.or([eb("until_date", "is", null), eb("until_date", ">=", firstDate)]),
        ]),
      ]),
    )
    .limit(500)
    .execute();
}

/** The first of some time-off rows (`awayRowsFrom`) that overlaps a span, or null. */
export function awayAmong(
  rows: Awaited<ReturnType<typeof awayRowsFrom>>,
  starts: number,
  ends: number,
): { id: string; kind: string } | null {
  for (const row of rows) {
    if (row.kind !== "regular") {
      const from = instantSeconds(row.starts_at);
      const until = instantSeconds(row.ends_at);
      if (from !== null && until !== null && from < ends && until > starts) {
        return { id: row.id, kind: row.kind };
      }
      continue;
    }
    if (regularOverlaps(row, starts, ends)) return { id: row.id, kind: row.kind };
  }
  return null;
}

const WEEKDAY_NAMES: readonly string[] = WEEKDAYS;

/**
 * Whether a regular unavailability (weekdays, a local start and end, from and until dates, a zone)
 * overlaps `starts`..`ends`, by wall clock in its zone: every local date the shift touches (and
 * the day before, for an overnight rule) is checked, so 13:00 is 13:00 across a clock change.
 */
export function regularOverlaps(
  rule: {
    weekdays: string | null;
    start_time: string | null;
    end_time: string | null;
    from_date: string | null;
    until_date: string | null;
    zone: string;
  },
  starts: number,
  ends: number,
): boolean {
  const days = new Set(
    (rule.weekdays ?? "")
      .split(",")
      .map((d) => WEEKDAY_NAMES.indexOf(d.trim()) + 1)
      .filter((d) => d > 0),
  );
  const from = parseLocalTime(rule.start_time ?? "");
  const until = parseLocalTime(rule.end_time ?? "");
  if (!days.size || from === null || until === null) return false;
  const first = addDaysToDate(localParts(starts * 1000, rule.zone).date, -1);
  const last = localParts(Math.max(starts, ends - 1) * 1000, rule.zone).date;
  for (let date = first; date <= last; date = addDaysToDate(date, 1)) {
    if (!days.has(isoWeekday(date))) continue;
    if (rule.from_date && date < rule.from_date) continue;
    if (rule.until_date && date > rule.until_date) continue;
    const a = wallClockToInstant(wallClockOf(date, from), rule.zone) / 1000;
    const b =
      wallClockToInstant(
        wallClockOf(until > from ? date : addDaysToDate(date, 1), until),
        rule.zone,
      ) / 1000;
    if (a < ends && b > starts) return true;
  }
  return false;
}

/**
 * The warnings a live shift is made with (ADR 0622): nobody on it within the uncovered window; its
 * person away over it; its person not qualified for its kind. A shift that is not live, and a
 * person with no account (a visiting coach), have none of the last two.
 */
export async function warningsFor(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  shift: Shift,
  values: Record<string, unknown>,
  known?: readonly CertificateGap[],
): Promise<StaffWarning[]> {
  if (!shift.live) return [];
  const warn = (code: StaffWarning["code"], message: string): StaffWarning => ({
    code,
    object: object.name,
    id,
    account: shift.account,
    message,
  });
  const label = object.label.toLowerCase();
  const out: StaffWarning[] = [];
  if (!shift.covered) {
    const now = Math.floor(Date.parse(ctx.now) / 1000);
    const window = now + (await rosterNumbers(ctx.db)).uncoveredDays * 86_400;
    if (shift.starts !== null && shift.starts >= now && shift.starts < window) {
      out.push(warn("uncovered", `This ${label} has nobody on it.`));
    }
    return out;
  }
  if (!shift.account) return out;
  const name = await nameOf(ctx, shift.account);
  // Whether someone is away is told only to them and to whoever may roster (admins, and anyone
  // granted the rosterers' permission, ADR 0625). Other staff never learn it, not even from a
  // write's answer. In a pack tool's run, "who" is the account the tool was called for.
  const mayKnow = actingAccount(ctx) === shift.account || (await mayRoster(ctx));
  if (mayKnow && shift.starts !== null && shift.ends !== null && shift.ends > shift.starts) {
    if (await awayOver(ctx, shift.account, shift.starts, shift.ends)) {
      out.push(warn("unavailable", `${name} said they are not available then.`));
    }
  }
  if (shift.kind && !(await qualified(ctx, object, shift.account, shift.kind))) {
    out.push(
      warn("not_qualified", `${name} is not marked as qualified for this kind of ${label}.`),
    );
  }
  // A certificate it needs and they lack (ADR 2460), told as time off is: to them and whoever rosters.
  if (mayKnow) {
    const gaps = known ?? (await shiftGaps(ctx, object, values, shift));
    for (const line of await gapLines(ctx, name, gaps)) out.push(warn("certificate", line));
  }
  // A booked shift staff make outside its person's open hours, or over its client's own (ADR
  // 0763): made, and said. A customer's is refused instead (staffing/free.ts).
  out.push(...(await bookedWarnings(ctx, object, id, shift, name, warn)));
  return out;
}

/** The `outside_hours` and `client_busy` warnings of a booked shift not yet ended (ADR 0763). */
async function bookedWarnings(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  shift: Shift,
  name: string,
  warn: (code: StaffWarning["code"], message: string) => StaffWarning,
): Promise<StaffWarning[]> {
  const def = object.staffed;
  const now = Math.floor(Date.parse(ctx.now) / 1000);
  const { starts, ends, account } = shift;
  if (!def?.open || !account || starts === null || ends === null || !(ends > starts)) return [];
  if (ends <= now) return [];
  const out: StaffWarning[] = [];
  const label = object.label.toLowerCase();
  const kindObject = kindObjectOf(object);
  const hours = await ctx.db
    .selectFrom("core_staff_hours")
    .selectAll()
    .where("account_id", "=", account)
    .execute();
  const kind = shift.kind && kindObject ? { object: kindObject, id: shift.kind } : undefined;
  if (!openCovers(hours, starts, ends, kind)) {
    out.push(warn("outside_hours", `This ${label} is outside ${name}'s open hours.`));
  }
  const table = objectTableOf(object.name);
  const clientCol = object.fields.find((f) => f.name === def.open?.client)?.column;
  const column = (f: string | undefined) => object.fields.find((x) => x.name === f)?.column;
  const startsCol = column(def.starts);
  const endsCol = column(def.ends);
  const stateCol = column(object.states?.field);
  if (shift.client && table && clientCol && startsCol && endsCol && stateCol) {
    const s = epochSeconds(startsCol);
    const e = epochSeconds(endsCol);
    const busy = await sql
      .raw<{ id: string }>(
        `SELECT id FROM ${table} WHERE ${clientCol} = ${literal(shift.client)} AND deleted_at IS NULL ` +
          `AND ${stateCol} IN (${def.live.map(literal).join(", ")}) AND id != ${literal(id)} ` +
          `AND ${s} < ${ends} AND ${e} > ${starts} LIMIT 1`,
      )
      .execute(ctx.db);
    if (busy.rows.length) {
      out.push(warn("client_busy", `The client already has another ${label} at that time.`));
    }
  }
  return out;
}

/**
 * What a staffed record would be made with (`staffing.check`, ADR 0622): its warnings and any
 * clash, as it is or with `account` as its person (null: nobody). Writes nothing.
 */
export async function checkShift(
  ctx: HandlerContext,
  object: ObjectDefinition,
  id: string,
  values: Record<string, unknown>,
  account?: string | null,
): Promise<{ warnings: StaffWarning[]; clash: Awaited<ReturnType<typeof described>> | null }> {
  const stored = (await shiftOf(ctx, object, values)) as Shift;
  const shift: Shift =
    account === undefined ? stored : { ...stored, covered: account !== null, account };
  const claim = claimOf(shift);
  const clash = claim ? await clashWith(ctx, object.name, id, claim) : null;
  return {
    warnings: await warningsFor(ctx, object, id, shift, values),
    clash: clash ? await described(ctx, clash) : null,
  };
}
