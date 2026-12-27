import type { CoreDatabase } from "@composable-os/db";
import {
  formatMoment,
  formatMoney,
  ROUTINE_ABOUT_ORDER,
  type RoutineFieldSlotManifest,
  type RoutineSlotManifest,
  STAFF_NAME_MAX,
  unroutineText,
} from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { ValidationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { loadRecord } from "../operations/record.ts";
import { loadOrderCurrency, toMinorUnits } from "../orders/settings.ts";
import { staffPrincipal } from "../principals.ts";

export type Db = Kysely<CoreDatabase>;

export type Values = Record<string, unknown>;

export function text(value: unknown): string | null {
  return value === null || value === undefined || value === "" ? null : String(value);
}

/** A record of an object, by registry name, as the host reads it (live rows only). */
export class Records {
  readonly #db: Db;
  readonly #cache = new Map<string, Promise<Values | null>>();
  /** Every record read for the email, for its related records. */
  readonly read = new Set<string>();
  /**
   * The fields that fed the email, by record: who last wrote each is checked (B2). A relation
   * followed on the way (`class.room` in `class.room.name`) is a `link`: which record the email
   * names is shown too (the third review).
   */
  readonly sources = new Map<
    string,
    { object: string; id: string; fields: Map<string, "value" | "link"> }
  >();
  /** The slot (or `$calendar`) being filled, and the fields each one read. */
  context = "";
  readonly bySlot = new Map<string, Set<string>>();
  note(object: string, id: unknown, field: string, kind: "value" | "link" = "value"): void {
    if (typeof id !== "string") return;
    const key = `${object}:${id}`;
    const found = this.sources.get(key) ?? { object, id, fields: new Map() };
    if (found.fields.get(field) !== "value") found.fields.set(field, kind);
    this.sources.set(key, found);
    const slot = this.bySlot.get(this.context) ?? new Set<string>();
    slot.add(markKey(object, id, field));
    this.bySlot.set(this.context, slot);
  }
  constructor(db: Db) {
    this.#db = db;
  }

  #currency: Promise<string | null> | undefined;
  /** The currency everything is sold in: what a price on a pack's record is in. */
  currency(): Promise<string | null> {
    this.#currency ??= loadOrderCurrency(this.#db as Kysely<CoreDatabase>);
    return this.#currency;
  }

  get(object: string, id: string): Promise<Values | null> {
    const key = `${object}:${id}`;
    let found = this.#cache.get(key);
    if (!found) {
      found = this.#load(object, id);
      this.#cache.set(key, found);
    }
    return found;
  }

  async #load(object: string, id: string): Promise<Values | null> {
    if (object === ROUTINE_ABOUT_ORDER) {
      const row = await this.#db
        .selectFrom("core_order")
        .select([
          "id",
          "email",
          "paid",
          "total",
          "currency",
          "balance_due_at",
          "state",
          "placed_as",
          "person_id",
        ])
        .where("id", "=", id)
        .executeTakeFirst();
      if (!row) return null;
      this.read.add(id);
      return {
        id: row.id,
        email: row.email,
        paid: Number(row.paid),
        total: Number(row.total),
        balance: Math.max(0, Number(row.total) - Number(row.paid)),
        currency: row.currency,
        balanceDueAt: row.balance_due_at,
        state: row.state,
        placedAs: row.placed_as,
        personId: row.person_id,
      };
    }
    const definition = getObject(object);
    if (!definition?.extension) return null;
    const record = await loadRecord(
      { db: this.#db, principal: staffPrincipal({ id: "system", role: "admin" }) },
      definition,
      id,
    );
    if (!record) return null;
    this.read.add(id);
    return { id: record.id, ...record.values };
  }
}

/** A mark's key: object, record and field. */
export const markKey = (o: string, r: string, f: string) => `${o}\u0000${r}\u0000${f}`;

/** The object a relation field points to, by registry name. */
function targetOf(object: string, field: string): string | null {
  const definition = object === ROUTINE_ABOUT_ORDER ? undefined : getObject(object);
  const found = definition?.fields.find((f) => f.name === field);
  return found?.options?.to ?? null;
}

/** The value at `path` from a record, walking relations; undefined when a record on the way is missing. */
export async function walk(
  records: Records,
  object: string,
  record: Values,
  path: string,
): Promise<unknown> {
  const segments = path.split(".");
  let currentObject = object;
  let current: Values | null = record;
  for (const [i, segment] of segments.entries()) {
    if (!current) return undefined;
    const value = current[segment];
    if (i === segments.length - 1) {
      records.note(currentObject, current.id, segment);
      return value;
    }
    const id = text(value);
    const to = targetOf(currentObject, segment);
    if (!id || !to) return undefined;
    // Which record the path goes through is shown too: an AI re-pointing a class at another room.
    records.note(currentObject, current.id, segment, "link");
    currentObject = to;
    current = await records.get(to, id);
  }
  return undefined;
}

/**
 * Why a value cannot be routine, collected while filling the slots, under the slot (or
 * `$calendar`) it was for: a message is held only for what its own words show (ADR 0670), as
 * its marks are checked (the third review), so a text's shorter title holds only the text.
 */
export interface Fill {
  values: Record<string, string | null>;
  problems: { slot: string; why: string }[];
}

export function zoneOf(value: unknown): string | null {
  const zone = text(value);
  return zone && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(zone) ? zone : null;
}

export async function fieldSlot(
  records: Records,
  object: string,
  record: Values,
  name: string,
  slot: RoutineFieldSlotManifest,
  fill: Fill,
): Promise<void> {
  const raw = await walk(records, object, record, slot.field);
  if (raw === null || raw === undefined || raw === "") {
    fill.values[name] = null;
    if (!slot.optional) fill.problems.push({ slot: name, why: `${name} is empty` });
    return;
  }
  const format = slot.format ?? "text";
  if (format === "text") {
    const value = String(raw);
    const why = unroutineText(value, slot.max ?? 120);
    fill.values[name] = value;
    if (why) fill.problems.push({ slot: name, why: `${name} holds ${why}` });
    return;
  }
  if (format === "money") {
    const currency = String(
      (slot.currency
        ? await walk(records, object, record, slot.currency)
        : await records.currency()) ?? "",
    );
    const amount = slot.currency || !currency ? Number(raw) : toMinorUnits(Number(raw), currency);
    const value = amount === null ? null : formatMoney(amount, currency);
    fill.values[name] = value;
    if (!value) fill.problems.push({ slot: name, why: `${name} is not an amount` });
    return;
  }
  if (format === "count") {
    const n = Number(raw);
    fill.values[name] = Number.isInteger(n) ? String(n) : null;
    if (!Number.isInteger(n))
      fill.problems.push({ slot: name, why: `${name} is not a whole number` });
    return;
  }
  const zone = slot.zone ? zoneOf(await walk(records, object, record, slot.zone)) : null;
  const value = formatMoment(String(raw), zone, format, slot.year === true);
  fill.values[name] = value;
  if (!value) fill.problems.push({ slot: name, why: `${name} is not a time` });
}

/**
 * The name of the account a user field holds (ADR 2363). The field is noted as a link: which
 * account it is may be the host's or a shipped pack's rule, never an AI's.
 */
export async function staffName(
  db: Db,
  records: Records,
  object: string,
  record: Values,
  name: string,
  slot: { staff: string; max?: number | undefined },
  fill: Fill,
): Promise<string | null> {
  records.note(object, record.id, slot.staff, "link");
  const account = text(record[slot.staff]);
  const row = account
    ? await db.selectFrom("core_user").select("name").where("id", "=", account).executeTakeFirst()
    : undefined;
  const value = row?.name?.trim() || null;
  const why = value ? unroutineText(value, slot.max ?? STAFF_NAME_MAX) : null;
  if (!value) fill.problems.push({ slot: name, why: `${name} is empty` });
  else if (why) fill.problems.push({ slot: name, why: `${name} holds ${why}` });
  return value;
}

/** A pack's value for a slot it may fill; refuses anything else (a pack's mistake, not data). */
export function packValue(
  name: string,
  slot: RoutineSlotManifest,
  value: string | number | boolean | undefined,
  zone: string | null,
  guardian: boolean,
): string | null {
  const refuse = (why: string): never => {
    throw new ValidationError(`Routine mail slot ${name}: ${why}`, { slot: name });
  };
  if ("choice" in slot) {
    if (value === undefined) refuse("pass one of its choices");
    const key = String(value);
    if (!Object.hasOwn(slot.choice, key)) refuse(`"${key}" is not one of its choices`);
    return (guardian ? slot.guardian?.[key] : undefined) ?? (slot.choice[key] as string);
  }
  if ("at" in slot) {
    if (value === undefined || value === null || value === "") {
      if (!slot.optional) refuse("pass a moment");
      return null;
    }
    const ms = typeof value === "string" ? Date.parse(value) : Number.NaN;
    if (!Number.isFinite(ms) || Math.abs(ms - Date.now()) > 2 * 366 * 86_400_000) {
      refuse("pass an ISO moment within two years");
    }
    return formatMoment(new Date(ms).toISOString(), zone, "datetime", slot.year === true);
  }
  if ("count" in slot) {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
      refuse("pass a whole number");
    }
    if ((value as number) > slot.count.max) refuse(`at most ${slot.count.max}`);
    return String(value);
  }
  if ("flag" in slot) {
    if (value !== undefined && typeof value !== "boolean") refuse("pass true or false");
    return value === true ? "" : null;
  }
  return refuse("is filled by the host");
}
