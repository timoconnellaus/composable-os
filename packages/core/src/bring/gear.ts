// The gear a class, a room or a one to one asks one person for, and what each way of having it costs
// them (stage 179, ADR 2390). One answer for a page, a booking, a drop-in's order and a reminder, so
// none of them can say another price: read as the host, from the records the booking's paths reach.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import {
  type BringOfManifest,
  type GearChoice,
  type GearOption,
  type GearWay,
  gearChoicesOf,
} from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { cannotPay, holdersOf, placesFor } from "../allowance/records.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { gearSource, lendable, onShelf, timeOf } from "../lends/booked.ts";
import { recordAt } from "../locations/values.ts";
import type { HandlerContext } from "../operation.ts";
import { loadRecord } from "../operations/record-shape.ts";
import { viewColumnOf } from "../records/columns.ts";
import { type PathReader, pathReader, pathTarget, UNREADABLE } from "../records/windows.ts";
import {
  type AnyRow,
  buyableSource,
  orgReader,
  type Reader,
  visibleSource,
} from "../visibility/index.ts";

type Values = Record<string, unknown>;

/** One thing asked for, with every way it is offered and its price to this person. */
export type AskedGear = Omit<GearOption, "start" | "last" | "gone"> & {
  /** Ways the business offers that it has none left for: said, never picked. */
  gone: GearWay[];
  /** What the business starts everybody on; null: they pick. */
  first: GearWay | null;
};

const text = (value: unknown): string | null => (typeof value === "string" && value ? value : null);

const truthy = (value: unknown) => value === true || value === 1 || value === "true";

const price = (value: unknown): number => {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
};

const idsIn = (value: unknown): string[] => {
  const list = typeof value === "string" && value.startsWith("[") ? jsonColumn(value) : value;
  return Array.isArray(list) ? list.map(String) : typeof list === "string" && list ? [list] : [];
};

/** A document field as it is read: parsed, or null. */
export const documentIn = (value: unknown): unknown =>
  typeof value === "string" && value ? jsonColumn(value) : (value ?? null);

/** A record a booking's paths reach, that says what to bring. */
export interface BringSource {
  object: ObjectDefinition;
  id: string;
  values: Values;
}

/**
 * The records `bringOf.of` reaches from `values`, as the host reads them and as they are at that
 * record's location; one in Trash is none.
 */
export async function bringSources(
  reader: Reader,
  object: ObjectDefinition,
  spec: Pick<BringOfManifest, "of">,
  paths: PathReader,
): Promise<BringSource[]> {
  const out: BringSource[] = [];
  for (const path of spec.of) {
    const id = await paths.read(path);
    const target = getObject(pathTarget(object, path) ?? "");
    if (!target?.bring || id === UNREADABLE || typeof id !== "string" || !id) continue;
    const found = await loadRecord(reader, target, id);
    if (!found) continue;
    const at = await paths.location();
    out.push({
      object: target,
      id,
      values: await recordAt(reader.db, target, id, found.values, at),
    });
  }
  return out;
}

/** The plans somebody holds that are good at a moment, by the plan's record id. */
async function plansHeld(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Values,
  personId: string,
  at: string,
  planObject: string,
): Promise<Set<string>> {
  const out = new Set<string>();
  const holders = await holdersOf(ctx, object, personId);
  const places = await placesFor(ctx, personId, holders);
  for (const holder of holders) {
    const link = holder.object.fields.find((f) => f.options?.to === planObject && !f.options.many);
    const plan = link ? text(holder.values[link.name]) : null;
    if (!plan) continue;
    // Good on the day is enough: a plan that covers no more classes this week still lends a towel.
    const why = cannotPay(holder, object, values, at, ctx.now, places);
    if (why === null || why === "not_covered" || why === "too_early") out.add(plan);
  }
  return out;
}

/** What one of a thing costs where it is sold; null when nobody can buy it now. */
async function priceSold(db: Kysely<CoreDatabase>, to: string, id: string): Promise<number | null> {
  const object = getObject(to);
  const field = object?.fields.find((f) => f.name === object.sellable?.price);
  const column = field ? viewColumnOf(field) : null;
  if (!object || !column) return null;
  let row: AnyRow | undefined;
  try {
    row = await db
      .selectFrom(buyableSource({ principal: { kind: "public" } }, object))
      .selectAll()
      .where("id", "=", id)
      .executeTakeFirst();
  } catch {
    return null;
  }
  const n = row ? Number(row[column] ?? Number.NaN) : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Everything a record made with `values` asks its person for: what they must have first. */
export async function gearAsked(
  ctx: HandlerContext,
  object: ObjectDefinition,
  values: Values,
  sources?: readonly BringSource[],
  /** What it is already: its own things are not in its way, nor those of the one it replaces. */
  own?: { ids: readonly (string | null)[]; said?: ReadonlyMap<string, GearWay | null> },
): Promise<AskedGear[]> {
  const spec = object.bringOf;
  if (!spec || (spec.unless && truthy(values[spec.unless]))) return [];
  const reader = orgReader(ctx.db);
  const paths = pathReader(reader, object, values);
  const from = sources ?? (await bringSources(reader, object, spec, paths));
  const personId = text(values[spec.person]);
  const at = spec.at ? text(await paths.read(spec.at)) : null;
  const held = new Map<string, Promise<Set<string>>>();
  const seen = new Set<string>();
  const out: AskedGear[] = [];
  let time: Awaited<ReturnType<typeof timeOf>> | undefined;
  for (const source of from) {
    const field = source.object.fields.find((f) => f.name === source.object.bring?.gear);
    const target = getObject(field?.options?.to ?? "");
    const gear = target?.gear;
    if (!field || !target || !gear) continue;
    for (const id of idsIn(source.values[field.name])) {
      if (seen.has(id)) continue;
      seen.add(id);
      const item = await loadRecord(reader, target, id);
      if (!item) continue;
      const v = item.values;
      const relation = (name: string | undefined) => target.fields.find((f) => f.name === name);
      const plans = relation(gear.freeWith);
      const planObject = plans?.options?.to;
      let free = false;
      if (plans && planObject && personId) {
        const wanted = idsIn(v[plans.name]);
        if (wanted.length) {
          const mine =
            held.get(planObject) ??
            plansHeld(ctx, object, values, personId, at ?? ctx.now, planObject);
          held.set(planObject, mine);
          const has = await mine;
          free = wanted.some((plan) => has.has(plan));
        }
      }
      const cost = (full: number) => ({ price: free ? 0 : full, free: free && full > 0 });
      const ways: AskedGear["ways"] = [{ way: "own", price: 0, free: false }];
      const gone: GearWay[] = [];
      const counted = gearSource(target, v);
      if (truthy(v[gear.borrow])) {
        let some = true;
        if (counted.lend) {
          if (time === undefined) time = await timeOf(ctx, object, values);
          some = !time || (await lendable(ctx, object, counted.lend, time, own?.ids ?? []));
        }
        if (some) ways.push({ way: "borrow", ...cost(price(v[gear.borrowPrice])) });
        else gone.push("borrow");
      }
      const sold = relation(gear.buy);
      const product = sold ? text(v[sold.name]) : null;
      const soldFor =
        product && sold?.options?.to ? await priceSold(ctx.db, sold.options.to, product) : null;
      if (soldFor !== null) {
        const some =
          !counted.buy || own?.said?.get(id) === "buy" || (await onShelf(ctx, counted.buy));
        if (some) ways.push({ way: "buy", ...cost(soldFor) });
        else gone.push("buy");
      }
      const must = truthy(v[gear.must]);
      if (!must) ways.push({ way: "none", price: 0, free: false });
      const first = text(v[gear.start]) as GearWay | null;
      out.push({
        id,
        name: item.title ?? target.label,
        must,
        ways,
        gone,
        first: first && first !== "none" && ways.some((w) => w.way === first) ? first : null,
      });
    }
  }
  return out.sort((a, b) => Number(b.must) - Number(a.must));
}

/**
 * What somebody said last time about each thing, from the newest of their bookings that says: "Same
 * as last time". One they bought is theirs now.
 */
export async function lastAnswers(
  db: Kysely<CoreDatabase>,
  object: ObjectDefinition,
  personId: string,
  except?: string,
): Promise<Map<string, GearWay>> {
  const reader = orgReader(db);
  const rows: { at: string; choices: GearChoice[] }[] = [];
  for (const other of listObjects()) {
    const spec = other.bringOf;
    if (!spec || other.extension !== object.extension) continue;
    const column = (name: string) => {
      const field = other.fields.find((f) => f.name === name);
      return field ? viewColumnOf(field) : null;
    };
    const person = column(spec.person);
    const choices = column(spec.choices);
    if (!person || !choices) continue;
    // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
    let query = (db as Kysely<any>)
      .selectFrom(visibleSource(reader, other))
      .select([`${choices} as choices`, "created_at as at"])
      .where(person, "=", personId)
      .where(choices, "is not", null);
    if (except) query = query.where("id", "!=", except);
    const found = (await query.orderBy("created_at", "desc").limit(12).execute()) as {
      at: string;
      choices: unknown;
    }[];
    for (const row of found) {
      rows.push({ at: String(row.at), choices: gearChoicesOf(documentIn(row.choices)) });
    }
  }
  const out = new Map<string, GearWay>();
  for (const row of rows.sort((a, b) => (a.at < b.at ? 1 : -1))) {
    for (const choice of row.choices) {
      if (choice.way && !out.has(choice.item)) {
        out.set(choice.item, choice.way === "buy" ? "own" : choice.way);
      }
    }
  }
  return out;
}

/** What somebody starts from: what they said last time where it is still offered, else the usual. */
export function startFrom(
  asked: AskedGear,
  last: ReadonlyMap<string, GearWay>,
): { start: GearWay | null; last: boolean } {
  const before = last.get(asked.id);
  if (before && asked.ways.some((w) => w.way === before)) return { start: before, last: true };
  return { start: asked.first, last: false };
}

/** The choice kept for one thing: the way said, its name and its price now. */
export function choiceOf(asked: AskedGear, way: GearWay | null): GearChoice {
  const offered = way ? asked.ways.find((w) => w.way === way) : undefined;
  return {
    item: asked.id,
    name: asked.name.slice(0, 200),
    must: asked.must,
    way: offered ? offered.way : null,
    price: offered?.price ?? 0,
  };
}

/** What a list of choices comes to, in the currency's major unit, without a float's leftovers. */
export function dueOf(choices: readonly GearChoice[]): number {
  return Math.round(choices.reduce((sum, c) => sum + c.price, 0) * 1000) / 1000;
}

/** The document as it is stored: a thing not said has no way. */
export function storedChoices(choices: readonly GearChoice[]) {
  return {
    items: choices.map(({ way, ...rest }) => ({ ...rest, ...(way ? { way } : {}) })),
  };
}
