// Time windows and staff-only rules on moves and creates (stage 31, ADR 0503). A `states`
// declaration may say when a customer may make a move (`window`), when they may create a record
// (`create.window`), and that while a boolean is true only staff and the host may (`staffOnly`).
// The transition engine (records/states.ts) checks them for a customer's write, against the
// host's clock in the write (`ctx.now`): the same rule for a customer on the web, in the app,
// through their own AI client or a pack's tool. Staff and the host are not bound.
//
// A window's ends are moments worked out from fields: a datetime of the record, or of the record
// one of its relations points to (`class.startsAt`), less whole local days in a zone (the same
// time of day, across a clock change) and then minutes. Each part may be a number or a number
// field, so the pack decides where the numbers come from (a class type's override over the
// organisation's default, copied by the host onto the class). What the Person holds may give a
// number of its own (stage 153, ADR 2130): a plan that books 14 days ahead where others book 7.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { type Kysely, sql } from "kysely";
import { type HeldCache, heldCache, heldTerms } from "../allowance/held.ts";
import { clientState } from "../client-scope.ts";
import { registryFieldName } from "../extensions/naming.ts";
import { getObject } from "../fields/index.ts";
import type {
  NightNumberDefinition,
  ObjectDefinition,
  WindowBoundDefinition,
  WindowDefinition,
  WindowNumberDefinition,
} from "../fields/types.ts";
import { locationOfRecord } from "../locations/index.ts";
import { byLocationFields, largestAt, recordAt, valuesAt } from "../locations/values.ts";
import type { HandlerContext } from "../operation.ts";
import { loadGeneralSettings } from "../settings.ts";
import { localDaysBefore, localParts } from "../time/local.ts";
import { orgReader, type Reader, visibleSource } from "../visibility/index.ts";
import { viewColumnOf } from "./columns.ts";
import { type RuleChange, rulesChanged, ruleWhenMade } from "./rule-changes.ts";

/**
 * Reads the values a record's paths name: its own fields, or through up to two relations
 * (ADR 0505), and the declaring extension's settings.
 */
export interface PathReader {
  read(path: string): Promise<unknown>;
  /** The declaring extension's setting: its stored value, else its declared default. */
  setting(name: string): Promise<unknown>;
  /** The location the record is at (ADR 0911), or null: whose own values are read (ADR 2280). */
  location(): Promise<string | null>;
  /**
   * What the record's Person holds that covers it says for a window's number (ADR 2130): one entry
   * for each holder, null where it says nothing; empty when they hold nothing that covers it.
   */
  held(term: string): Promise<(number | null)[]>;
}

/**
 * What readers of one call share, so that judging a page of records reads each class type, plan
 * and setting once at each location (ADR 2280).
 */
export interface ReadCache {
  /** Records read through a relation, by object, id and, where they can differ, location. */
  readonly records: Map<string, Promise<Record<string, unknown> | null>>;
  /** Each extension's settings, by extension and location. */
  readonly settings: Map<string, Promise<Record<string, unknown>>>;
  /** Each extension's settings that changed on a day (ADR 2482). */
  readonly changes: Map<string, Promise<RuleChange[]>>;
  readonly held: HeldCache;
}

export function readCache(): ReadCache {
  return { records: new Map(), settings: new Map(), changes: new Map(), held: heldCache() };
}

/**
 * A reader over `after` (the record as the write leaves it) for `object`, reading each record
 * once. Every field a path names is the declaring extension's (the SDK checks it): on another
 * extension's object, the field this extension adds to it (`<extension>.<field>` in the registry).
 *
 * A related record and a setting are read as they are at the record's location (ADR 2280): the
 * class type of a class at Harbour Road with Harbour Road's own numbers, where it has any.
 */
export function pathReader(
  ctx: Reader,
  object: ObjectDefinition,
  after: Record<string, unknown>,
  cache: ReadCache = readCache(),
  /** The stored record's id, when it is one: its rules are those it was made under (ADR 2482). */
  stored: string | null = null,
): PathReader {
  const ext = object.extension;
  const { records } = cache;
  let at: Promise<string | null> | undefined;
  const location = () => {
    at ??= locationOfRecord(ctx, object, after);
    return at;
  };
  const load = async (target: ObjectDefinition, id: string) => {
    // Only what can differ asks where the record is.
    const where = byLocationFields(target).length ? await location() : null;
    const key = where ? `${target.name}:${id}@${where}` : `${target.name}:${id}`;
    const cached = records.get(key);
    if (cached) return cached;
    const promise = (async () => {
      // The host's own read (on a customer's call its principal is the organisation's).
      // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
      const stored = (await (ctx.db as Kysely<any>)
        .selectFrom(visibleSource(ctx, target))
        .selectAll()
        .where("id", "=", id)
        .executeTakeFirst()) as Record<string, unknown> | undefined;
      if (!stored) return null;
      const values: Record<string, unknown> = {};
      for (const field of target.fields) {
        // A relation to many has no column of its own: its view gives the list.
        const column = viewColumnOf(field);
        if (column && Object.hasOwn(stored, column)) values[field.name] = stored[column];
      }
      return where ? recordAt(ctx.db, target, id, values, where) : values;
    })();
    records.set(key, promise);
    return promise;
  };
  /** A field's registry name on `on`: this extension's own name there. */
  const nameOn = (on: ObjectDefinition, local: string) =>
    ext ? registryFieldName(ext, on.name, local) : local;
  let settings: Promise<Record<string, unknown>> | undefined;
  const loadSettings = () => {
    if (!ext) return Promise.resolve<Record<string, unknown>>({});
    const usual = cache.settings.get(ext) ?? extensionSettingValues(ctx.db, ext);
    cache.settings.set(ext, usual);
    settings ??= location().then((where) => {
      if (!where) return usual;
      const key = `${ext}@${where}`;
      const known =
        cache.settings.get(key) ??
        Promise.all([usual, valuesAt(ctx.db, { owner: ext, record: "" }, where)]).then(
          ([values, own]) => ({ ...values, ...own }),
        );
      cache.settings.set(key, known);
      return known;
    });
    return settings;
  };
  let made: Promise<string | null> | undefined;
  /** A setting as it was when a stored record was made, where it has changed on a day since. */
  const whenMade = async (name: string): Promise<unknown> => {
    if (!ext || !stored) return null;
    const known = cache.changes.get(ext) ?? rulesChanged(ctx.db, ext);
    cache.changes.set(ext, known);
    const changes = (await known).filter((c) => c.setting === name);
    if (!changes.length) return null;
    // A location with its own number was not changed by it.
    const where = await location();
    if (where && name in (await valuesAt(ctx.db, { owner: ext, record: "" }, where))) return null;
    made ??= madeAt(ctx.db, object, stored);
    const at = await made;
    return at ? (ruleWhenMade(changes, name, at)?.was ?? null) : null;
  };
  return {
    async read(path) {
      const parts = path.split(".");
      let values: Record<string, unknown> | null = after;
      let on: ObjectDefinition = object;
      for (const [i, part] of parts.entries()) {
        if (!values) return null;
        const name = i === 0 ? part : nameOn(on, part);
        const value = values[name] ?? null;
        if (i === parts.length - 1) return value;
        const to = on.fields.find((f) => f.name === name)?.options?.to;
        const target = to ? getObject(to) : undefined;
        if (typeof value !== "string" || !value || !target) return null;
        values = await load(target, value);
        // Set but not readable (in Trash, gone): not an empty rule (ADR 0507).
        if (!values) return UNREADABLE;
        on = target;
      }
      return null;
    },
    async setting(name) {
      return (await whenMade(name)) ?? (await loadSettings())[name] ?? null;
    },
    location,
    held(term) {
      return heldTerms(ctx, object, after, term, cache.held);
    },
  };
}

/** When a stored record was made, read as the host. */
async function madeAt(
  db: Kysely<CoreDatabase>,
  object: ObjectDefinition,
  id: string,
): Promise<string | null> {
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const row = (await (db as Kysely<any>)
    .selectFrom(visibleSource(orgReader(db), object))
    .select("created_at")
    .where("id", "=", id)
    .executeTakeFirst()) as { created_at: string } | undefined;
  return row ? new Date(row.created_at).toISOString() : null;
}

/** The object the relation at the end of `path` points to, by registry name; null when it is none. */
export function pathTarget(object: ObjectDefinition, path: string): string | null {
  let on: ObjectDefinition | undefined = object;
  let to: string | null = null;
  for (const [i, part] of path.split(".").entries()) {
    if (!on) return null;
    const name: string =
      i > 0 && object.extension ? registryFieldName(object.extension, on.name, part) : part;
    to = on.fields.find((f) => f.name === name)?.options?.to ?? null;
    on = to ? getObject(to) : undefined;
  }
  return to;
}

/**
 * Each installed extension's declared defaults as last read, with the install they were read from:
 * a manifest is large, and every write that follows a rule asks for these. The install is asked
 * each time, so a new one is read at once.
 */
const declaredSettings = clientState<
  Map<string, { stamp: string; defaults: Record<string, unknown> }>
>(() => new Map());

async function settingDefaultsOf(
  db: Kysely<CoreDatabase>,
  ext: string,
): Promise<Record<string, unknown>> {
  const known = declaredSettings.get();
  const held = known.get(ext);
  const stamp = sql<string>`CAST(updated_at AS text) || ':' || commit_oid || ':' || CAST(features AS text)`;
  const row = await db
    .selectFrom("core_extensions")
    .select([
      stamp.as("stamp"),
      // Only the declared settings, not the whole manifest, and only when it has changed.
      sql<unknown>`CASE WHEN ${stamp} = ${held?.stamp ?? ""} THEN NULL ELSE manifest -> 'settings' END`.as(
        "settings",
      ),
    ])
    .where("id", "=", ext)
    .executeTakeFirst();
  if (held && row?.stamp === held.stamp) return held.defaults;
  const defaults = Object.fromEntries(
    Object.entries(
      row?.settings == null ? {} : jsonColumn<Record<string, { default?: unknown }>>(row.settings),
    ).map(([name, s]) => [name, s.default ?? null]),
  );
  if (row) known.set(ext, { stamp: row.stamp, defaults });
  return defaults;
}

/** An extension's settings by name: each stored value, else its declared default (ADR 0505). */
export async function extensionSettingValues(
  db: Kysely<CoreDatabase>,
  ext: string,
): Promise<Record<string, unknown>> {
  const [stored, defaults] = await Promise.all([
    db
      .selectFrom("core_extension_settings")
      .select("value")
      .where("extension_id", "=", ext)
      .executeTakeFirst(),
    settingDefaultsOf(db, ext),
  ]);
  return { ...defaults, ...(stored ? jsonColumn<Record<string, unknown>>(stored.value) : {}) };
}

/**
 * What a path reads when a relation on the way is set but its record cannot be read (a class type
 * in Trash): never taken for an empty value, so a rule falls to no default. A window it names
 * cannot be worked out, and a staff-only or closed flag it names counts as set (ADR 0507).
 */
export const UNREADABLE: unique symbol = Symbol("unreadable");

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

/** A bound's moment (ms), or null when one of the values it is worked out from is empty. */
export async function boundMoment(
  ctx: Pick<HandlerContext, "db">,
  reader: PathReader,
  bound: WindowBoundDefinition,
  end: "from" | "until" = "until",
): Promise<number | null> {
  const b = typeof bound === "string" ? { at: bound } : bound;
  const at = await reader.read(b.at);
  const instant = typeof at === "string" ? Date.parse(at) : Number.NaN;
  if (Number.isNaN(instant)) return null;
  const moment = await boundFrom(ctx, reader, b, end);
  return moment ? moment(instant) : null;
}

/**
 * One of a bound's numbers, or null when it cannot be worked out. `longest` picks the one that gives
 * the longer window, of two (ADR 2130).
 */
export async function windowNumber(
  reader: PathReader,
  value: WindowNumberDefinition | undefined,
  longest: (a: number, b: number) => number,
): Promise<number | null> {
  if (value === undefined) return 0;
  if (typeof value === "number") return value;
  if (typeof value === "string") return asNumber(await reader.read(value));
  const number = await numberFrom(reader, value, longest);
  if (number === null || !value.within) return number;
  // Never past another number, less so many (ADR 2331): 0 when there is no room for it.
  const { less, ...other } = value.within;
  const most = await numberFrom(reader, other, longest);
  return most === null ? number : Math.min(number, Math.max(0, most - less));
}

async function numberFrom(
  reader: PathReader,
  value: Exclude<WindowNumberDefinition, number | string>,
  longest: (a: number, b: number) => number,
): Promise<number | null> {
  // A field's value, else the extension's setting (ADR 0505).
  const first = value.first === undefined ? null : await reader.read(value.first);
  const raw = first ?? (value.field === undefined ? null : await reader.read(value.field));
  if (raw === UNREADABLE) return null;
  const own = asNumber(raw);
  const usual = async () =>
    value.setting === undefined ? null : asNumber(await reader.setting(value.setting));
  if (value.held === undefined) return own ?? (await usual());
  const held = await reader.held(value.held);
  if (!held.length) {
    const unheld =
      own === null && value.unheld !== undefined
        ? asNumber(await reader.setting(value.unheld))
        : null;
    return own ?? unheld ?? (await usual());
  }
  const numbers = own === null ? [] : [own];
  for (const n of held) {
    const theirs = n ?? own ?? (await usual());
    if (theirs === null) return null;
    numbers.push(theirs);
  }
  return numbers.reduce((a, b) => longest(a, b));
}

/** A choice as the record leaves it: its own answer, else the business's (ADR 2330). */
export async function chosenOf(
  reader: PathReader,
  choice: { field?: string | undefined; setting?: string | undefined },
): Promise<unknown> {
  const own = choice.field === undefined ? null : await reader.read(choice.field);
  if (own !== null && own !== undefined && own !== "") return own;
  return choice.setting === undefined ? null : reader.setting(choice.setting);
}

/**
 * The largest a number read from a field or a setting is anywhere: the setting's own value, any
 * record's, any location's. Null when it is set nowhere, so that a sweep which needs it reads
 * nothing more.
 */
export async function largestOf(
  db: Kysely<CoreDatabase>,
  object: ObjectDefinition,
  number: { field?: string | undefined; setting?: string | undefined },
): Promise<number | null> {
  const found: (number | null)[] = [];
  const ext = object.extension;
  if (number.setting !== undefined && ext) {
    found.push(
      asNumber((await extensionSettingValues(db, ext))[number.setting]),
      await largestAt(db, ext, number.setting),
    );
  }
  if (number.field !== undefined) {
    const parts = number.field.split(".");
    const last = parts.pop() as string;
    const target = parts.length ? getObject(pathTarget(object, parts.join(".")) ?? "") : object;
    const name = target && parts.length && ext ? registryFieldName(ext, target.name, last) : last;
    const column = target?.fields.find((f) => f.name === name)?.column;
    if (target && column) {
      const { rows } = await sql<{ most: number | string | null }>`SELECT max(${sql.ref(column)}) AS
        most FROM ${sql.table(target.source)}`.execute(db);
      found.push(asNumber(rows[0]?.most), await largestAt(db, target.name, name));
    }
  }
  const numbers = found.filter((n): n is number => n !== null);
  return numbers.length ? Math.max(...numbers) : null;
}

/** The days a window opens at, for whoever takes the place and for someone holding a plan. */
export interface OpensDays {
  /** Whether they hold something that covers it. */
  holds: boolean;
  /** Theirs. */
  days: number | null;
  /** What a holder gets that has no number of its own. */
  holderDays: number | null;
}

/** How many days ahead a bound opens for the reader's Person, and for someone with a plan. */
export async function opensDays(
  reader: PathReader,
  bound: WindowBoundDefinition | undefined,
): Promise<OpensDays> {
  const value = typeof bound === "object" ? bound.daysBefore : undefined;
  const days = await windowNumber(reader, value, Math.max);
  if (typeof value !== "object" || value.held === undefined) {
    return { holds: false, days, holderDays: days };
  }
  const { held, unheld: _unheld, ...usual } = value;
  return {
    holds: (await reader.held(held)).length > 0,
    days,
    holderDays: await windowNumber(reader, usual, Math.max),
  };
}

/**
 * A bound's days, minutes and zone, read once: the moment it gives for a record whose `at` is
 * `instant` (ms), or null when one of the values it is worked out from is empty. Free times judge
 * every start time against one window with it, reading nothing per time (ADR 0763). `end` is which
 * end of a window it is, for the longer of two numbers (ADR 2130).
 */
export async function boundFrom(
  ctx: Pick<HandlerContext, "db">,
  reader: PathReader,
  bound: WindowBoundDefinition,
  end: "from" | "until" = "until",
): Promise<((instant: number) => number) | null> {
  const b = typeof bound === "string" ? { at: bound } : bound;
  // The end a window opens at is longer the further back it is; the end it closes at, the nearer.
  const longest = end === "from" ? Math.max : Math.min;
  const days = await windowNumber(reader, b.daysBefore, longest);
  const minutes = await windowNumber(reader, b.minutesBefore, longest);
  const after = await windowNumber(reader, b.minutesAfter, end === "from" ? Math.min : Math.max);
  if (days === null || minutes === null || after === null) return null;
  const minuteOfDay = b.atMinute === undefined ? null : await dayTime(reader, b.atMinute);
  if (minuteOfDay === UNREADABLE) return null;
  const later = b.orLater === undefined ? null : await reader.read(b.orLater);
  if (later === UNREADABLE) return null;
  const laterMs = typeof later === "string" ? Date.parse(later) : Number.NaN;
  // A later moment of the record's own stands instead of the one worked out (ADR 2253).
  const orLater = (moment: number) => (laterMs > moment ? laterMs : moment);
  const whole = Math.trunc(days);
  // Half a day is twelve hours: with a clock time of its own, only the whole days count.
  const partOfDay = minuteOfDay === null ? (days - whole) * 1440 : 0;
  const less = Math.round((minutes - after + partOfDay) * 60_000);
  const night = b.nightBefore ? await nightOf(reader, b.nightBefore) : null;
  if (night === UNREADABLE) return null;
  if (whole === 0 && minuteOfDay === null && !night) return (instant) => orLater(instant - less);
  const zoneValue = b.zone ? await reader.read(b.zone) : null;
  // An empty zone is the organisation's (ADR 0507); an unreadable one is not known.
  if (zoneValue === UNREADABLE) return null;
  const zone =
    typeof zoneValue === "string" && zoneValue
      ? zoneValue
      : (await loadGeneralSettings(ctx.db)).timezone;
  return (instant) => {
    if (night) {
      const local = localParts(instant, zone);
      if (local.hour * 60 + local.minute < night.startsBefore) {
        return orLater(localDaysBefore(instant, 1, zone, night.at));
      }
      if (whole === 0 && minuteOfDay === null) return orLater(instant - less);
    }
    const at = localDaysBefore(instant, whole, zone, minuteOfDay);
    // On the day itself at a time that is after it: the day before, or it would never open.
    if (minuteOfDay !== null && whole >= 0 && at >= instant) {
      return orLater(localDaysBefore(instant, whole + 1, zone, minuteOfDay) - less);
    }
    return orLater(at - less);
  };
}

/**
 * The clock times of a bound's `nightBefore` (ADR 2241), or null when it does not apply: the
 * record's own two, else the settings', which give way to a time before the record's kind has of its
 * own (`unless`).
 */
async function nightOf(
  reader: PathReader,
  def: NonNullable<Exclude<WindowBoundDefinition, string>["nightBefore"]>,
): Promise<{ startsBefore: number; at: number } | null | typeof UNREADABLE> {
  const both = async (read: (n: NightNumberDefinition) => Promise<unknown>) => {
    const raw = [await read(def.startsBefore), await read(def.at)];
    if (raw.includes(UNREADABLE)) return UNREADABLE;
    const [startsBefore = null, at = null] = raw.map(asNumber);
    return startsBefore === null || at === null ? null : { startsBefore, at };
  };
  const own = await both(async (n) => (n.field ? reader.read(n.field) : null));
  if (own) return own;
  const unless = def.unless ? await reader.read(def.unless) : null;
  if (unless === UNREADABLE) return UNREADABLE;
  if (asNumber(unless) !== null) return null;
  return both(async (n) => (n.setting ? reader.setting(n.setting) : null));
}

/** A bound's own time of day, in minutes from midnight; null when it has none (the same time). */
async function dayTime(
  reader: PathReader,
  value: WindowNumberDefinition,
): Promise<number | null | typeof UNREADABLE> {
  const raw =
    typeof value === "number"
      ? value
      : typeof value === "string"
        ? await reader.read(value)
        : value.field === undefined
          ? null
          : await reader.read(value.field);
  if (raw === UNREADABLE) return UNREADABLE;
  const own = asNumber(raw);
  const minute =
    own ??
    (typeof value === "object" && value.setting !== undefined
      ? asNumber(await reader.setting(value.setting))
      : null);
  return minute === null ? null : Math.min(Math.max(Math.trunc(minute), 0), 1439);
}

/**
 * Whether `ctx.now` is inside `window` for a record starting at each of many times, judged as
 * `windowRefusal` judges one (from inclusive, until exclusive; a bound that cannot be worked out
 * refuses): `startsField` is the record's start, the `at` of the bounds that name it; a bound at
 * another path is read once. For free times (ADR 0763).
 */
export async function windowJudge(
  ctx: HandlerContext,
  reader: PathReader,
  window: WindowDefinition,
  startsField: string,
): Promise<(startsMs: number) => boolean> {
  const now = Date.parse(ctx.now);
  const side = async (end: "from" | "until") => {
    const bound = window[end];
    if (bound === undefined) return undefined;
    const b = typeof bound === "string" ? { at: bound } : bound;
    if (b.at !== startsField) {
      const fixed = await boundMoment(ctx, reader, b, end);
      return fixed === null ? null : () => fixed;
    }
    return boundFrom(ctx, reader, b, end);
  };
  const from = await side("from");
  const until = await side("until");
  if (from === null || until === null) return () => false;
  return (startsMs) =>
    (from === undefined || now >= from(startsMs)) && (until === undefined || now < until(startsMs));
}

/** Why a customer is outside a window now, or null when they are inside it. */
export interface WindowRefusal {
  rule: "window_not_open" | "window_closed" | "window_unknown";
  message: string;
  opensAt?: string;
  closesAt?: string;
}

/**
 * Whether `ctx.now` is inside `window` (from inclusive, until exclusive) for the record as the
 * write leaves it. Null inside; the refusal otherwise.
 */
export async function windowRefusal(
  ctx: HandlerContext,
  reader: PathReader,
  window: WindowDefinition | undefined,
  what: string,
): Promise<WindowRefusal | null> {
  if (!window) return null;
  const now = Date.parse(ctx.now);
  const from =
    window.from === undefined ? undefined : await boundMoment(ctx, reader, window.from, "from");
  const until =
    window.until === undefined ? undefined : await boundMoment(ctx, reader, window.until, "until");
  if (from === null || until === null) {
    return {
      rule: "window_unknown",
      message: `${what} cannot be done now: when it is allowed cannot be worked out`,
    };
  }
  const iso = (ms: number) => new Date(ms).toISOString();
  const times = {
    ...(from !== undefined ? { opensAt: iso(from) } : {}),
    ...(until !== undefined ? { closesAt: iso(until) } : {}),
  };
  if (from !== undefined && now < from) {
    return { rule: "window_not_open", message: `${what} opens at ${iso(from)}`, ...times };
  }
  if (until !== undefined && now >= until) {
    return { rule: "window_closed", message: `${what} closed at ${iso(until)}`, ...times };
  }
  return null;
}

/** Whether a `staffOnly` flag (any of them, ADR 0505) is set for the record as the write leaves it. */
export async function staffOnlySet(
  reader: PathReader,
  paths: string | readonly string[] | undefined,
): Promise<boolean> {
  for (const path of paths === undefined ? [] : typeof paths === "string" ? [paths] : paths) {
    const value = await reader.read(path);
    if (value === UNREADABLE) return true;
    if (value === true || value === 1 || value === "1" || value === "true") return true;
  }
  return false;
}

/** A refusal for a customer outside a staff-only rule. */
export function staffOnlyMessage(what: string): string {
  return `${what} is made by staff only`;
}
