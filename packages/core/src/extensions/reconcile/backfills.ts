// Statements the schema reconciler (`../reconciler.ts`) adds to a plan to bring existing rows
// in line with a changed declaration: clean-ups and backfills.

import { CompiledQuery } from "kysely";
import { termsSyncStatements } from "../../allowance/index.ts";
import { backfillCounters } from "../../capacity/records.ts";
import { backfillStockCounters } from "../../stock/index.ts";
import { ident } from "../naming.ts";
import type { ObjectState, SchemaState } from "../schema.ts";
import { jsonIds, sqlString } from "./ddl.ts";

/**
 * The recorded journey signals (stage 53, ADR 0802) of signals this extension no longer
 * declares: when each Person last did something it stopped naming is not kept. Nor are the
 * tallies (stage 82, ADR 1020) of a signal no longer counted.
 */
export function signalCleanup(
  current: SchemaState,
  next: SchemaState,
  ext: string,
): CompiledQuery[] {
  const ids = (state: SchemaState, counted: boolean) =>
    new Set(
      state.objects
        .filter((o) => o.extensionId === ext)
        .flatMap((o) =>
          (o.definition.signals ?? []).flatMap((s) => (!counted || s.counted ? [s.id] : [])),
        ),
    );
  const drop = (table: string, counted: boolean) => {
    const kept = ids(next, counted);
    const gone = [...ids(current, counted)].filter((id) => !kept.has(id));
    return gone.length
      ? [
          CompiledQuery.raw(`DELETE FROM ${table} WHERE signal IN ${jsonIds()}`, [
            JSON.stringify(gone),
          ]),
        ]
      : [];
  };
  return [...drop("core_person_signal", false), ...drop("core_person_tally", true)];
}

/**
 * A counter for every record of the extension's objects with a capacity that has none (ADR 0431):
 * records made before their object declared one, and seed records. Pools first, so a record's
 * counter can name its pool's. Records with counters are left alone.
 */
/**
 * Field exceptions (ADR 0620) of fields a series no longer copies: a field taken out of `copy` is
 * no longer the series' to write, so an exception on it means nothing and `recurring.follow`
 * would refuse to clear it. Deleted at each reconcile of the series' extension.
 */
export function exceptionCleanup(state: SchemaState, ext: string): CompiledQuery[] {
  return state.objects.flatMap((object) => {
    const declared = object.definition.recurring;
    if (object.extensionId !== ext || object.status !== "active" || !declared) return [];
    const generated = `${ext}.${declared.generates}`;
    const copied = Object.keys(declared.copy ?? {});
    return [
      CompiledQuery.raw(
        `DELETE FROM core_recurrence_exception WHERE object_type = ?${copied.length ? ` AND field NOT IN (${copied.map(() => "?").join(", ")})` : ""}`,
        [generated, ...copied],
      ),
    ];
  });
}

/** Where a base record's name is read, for a title taken from it. */
export const BASE_TITLES: Record<string, { view: string; column: string }> = {
  person: { view: "rec_person", column: "display_name" },
  organisation: { view: "rec_organisation", column: "name" },
};

/**
 * `titleDefault` (ADR 0246, amended 2026-11-30): live records left untitled are named after
 * their first filled relation, as a new one is when it is made. This covers records made before
 * the object declared it (an enrolment named by its code until U14) and any written without one.
 * Only an empty title is filled; nothing anyone wrote is changed.
 */
export function titleBackfill(state: SchemaState, ext: string): CompiledQuery[] {
  const statements: CompiledQuery[] = [];
  const columnOf = (object: ObjectState, local: string) =>
    state.fields.find(
      (f) =>
        f.object === object.name &&
        f.localName === local &&
        f.tableName === object.tableName &&
        f.status === "active",
    );
  for (const object of state.objects) {
    const { titleDefault, titleField } = object.definition;
    if (object.extensionId !== ext || object.status !== "active") continue;
    if (!titleDefault?.from.length || !titleField) continue;
    const title = columnOf(object, titleField)?.columnName;
    if (!title) continue;
    const sources: string[] = [];
    for (const local of titleDefault.from) {
      const relation = columnOf(object, local);
      const to = relation?.definition.to;
      if (!relation?.columnName || !to || relation.definition.many) continue;
      const base = BASE_TITLES[to];
      if (base) {
        sources.push(
          `(SELECT r.${ident(base.column)} FROM ${ident(base.view)} r WHERE r.id = t.${ident(relation.columnName)})`,
        );
        continue;
      }
      const target = state.objects.find((o) => o.name === to && o.status === "active");
      const targetTitle =
        target?.definition.titleField && columnOf(target, target.definition.titleField)?.columnName;
      if (!target || !targetTitle) continue;
      sources.push(
        `(SELECT NULLIF(r.${ident(targetTitle)}, '') FROM ${ident(target.tableName)} r WHERE r.id = t.${ident(relation.columnName)} AND r.deleted_at IS NULL)`,
      );
    }
    if (!sources.length) continue;
    const named = sources.length === 1 ? sources[0] : `coalesce(${sources.join(", ")})`;
    const suffix = titleDefault.suffix ? ` || ${sqlString(titleDefault.suffix)}` : "";
    statements.push(
      CompiledQuery.raw(
        `UPDATE ${ident(object.tableName)} AS t SET ${ident(title)} = ${named}${suffix} WHERE coalesce(t.${ident(title)}, '') = '' AND t.deleted_at IS NULL AND ${named} IS NOT NULL`,
      ),
    );
  }
  return statements;
}

/**
 * A plan object that starts keeping its prices as records (stage 151, ADR 2110): each plan that has
 * a price of its own becomes a plan with one price of the same amount, every one of the plan's
 * interval, with no contract, shown to members. Only when the price object is new here, and only
 * for a plan with no price record, so a price staff later delete stays deleted. Nothing already
 * running reads it: a subscription keeps the price it was agreed at.
 */
export function planPriceBackfill(
  current: SchemaState,
  next: SchemaState,
  ext: string,
  now: string,
): CompiledQuery[] {
  const statements: CompiledQuery[] = [];
  for (const plan of next.objects) {
    const sellable = plan.definition.sellable;
    const recurring = sellable?.recurring;
    const prices = recurring?.prices;
    if (plan.extensionId !== ext || plan.status !== "active" || !prices || !recurring) continue;
    const kept = next.objects.find(
      (o) => o.status === "active" && o.extensionId === ext && o.localName === prices.object,
    );
    if (!kept) continue;
    if (current.objects.some((o) => o.name === kept.name && o.status === "active")) continue;
    const columnIn = (object: ObjectState, local: string | undefined) => {
      const found = next.fields.find(
        (f) =>
          f.object === object.name &&
          f.localName === local &&
          f.tableName === object.tableName &&
          f.status === "active",
      );
      return found?.columnName ? ident(found.columnName) : null;
    };
    const old = columnIn(plan, sellable.price);
    const columns = [prices.plan, prices.amount, prices.unit, prices.count].map((name) =>
      columnIn(kept, name),
    );
    if (!old || columns.some((c) => !c)) continue;
    const lengthUnit = columnIn(kept, prices.lengthUnit);
    const shown = columnIn(kept, prices.shown);
    const extra: [string, string][] = [];
    if (lengthUnit) extra.push([lengthUnit, "none"]);
    if (shown) extra.push([shown, "shown"]);
    const into = ["id", "created_at", "updated_at", ...columns, ...extra.map(([c]) => c)];
    const values = [
      // One each, from the plan's own id: running it twice adds nothing.
      "'rec_price_' || t.id",
      "CAST(? AS timestamptz)",
      "CAST(? AS timestamptz)",
      "t.id",
      `t.${old}`,
      "?",
      "1",
      ...extra.map(() => "?"),
    ];
    statements.push(
      CompiledQuery.raw(
        `INSERT INTO ${ident(kept.tableName)} (${into.join(", ")}) SELECT ${values.join(", ")} FROM ${ident(plan.tableName)} t WHERE t.${old} IS NOT NULL AND t.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM ${ident(kept.tableName)} p WHERE p.${columns[0]} = t.id) ON CONFLICT DO NOTHING`,
        [now, now, recurring.interval, ...extra.map(([, v]) => v)],
      ),
    );
  }
  return statements;
}

export function capacityBackfill(
  state: SchemaState,
  ext: string,
  now: string,
  pg: boolean,
): CompiledQuery[] {
  // Stock objects' records each get a counter with nothing on hand (ADR 0680).
  const stocked = state.objects
    .filter((o) => o.extensionId === ext && o.status === "active" && o.definition.stock)
    .map((o) =>
      backfillStockCounters({
        object: o.name,
        table: ident(o.tableName),
        now,
        pg,
        startsOff: o.definition.stock?.startsOff === true,
      }),
    );
  const objects = state.objects.filter(
    (o) => o.extensionId === ext && o.status === "active" && o.definition.capacity,
  );
  const ordered = [
    ...objects.filter((o) => !o.definition.capacity?.pool),
    ...objects.filter((o) => o.definition.capacity?.pool),
  ];
  const statements: CompiledQuery[] = [...stocked];
  for (const object of ordered) {
    const capacity = object.definition.capacity;
    if (!capacity) continue;
    const column = (local: string) =>
      state.fields.find(
        (f) =>
          f.object === object.name &&
          f.extensionId === ext &&
          f.localName === local &&
          f.tableName === object.tableName,
      );
    const places = column(capacity.places);
    if (!places?.columnName) continue;
    const pool = capacity.pool ? column(capacity.pool) : undefined;
    statements.push(
      backfillCounters({
        object: object.name,
        table: ident(object.tableName),
        placesColumn: ident(places.columnName),
        pool:
          pool?.columnName && pool.definition.to
            ? { column: ident(pool.columnName), object: pool.definition.to }
            : undefined,
        now,
        pg,
      }),
    );
  }
  return statements;
}

/**
 * Every holder's terms, derived again from its stored record (ADR 0494), for each of the
 * extension's objects that holds an allowance: records made before their object declared it, seed
 * records, and every record when the declaration changes (another uses field, other live states).
 * Each keeps the zone it was given; one with none gets the organisation's.
 */
export function allowanceBackfill(
  state: SchemaState,
  ext: string,
  orgZone: string,
  now: string,
): CompiledQuery[] {
  const statements: CompiledQuery[] = [];
  for (const object of state.objects) {
    const declared = object.definition.allowance;
    if (object.extensionId !== ext || object.status !== "active") continue;
    if (!declared || !("holds" in declared)) continue;
    const h = declared.holds;
    const field = (local: string | undefined) =>
      local === undefined
        ? undefined
        : state.fields.find(
            (f) =>
              f.object === object.name &&
              f.extensionId === ext &&
              f.localName === local &&
              f.tableName === object.tableName &&
              f.status === "active",
          );
    const column = (local: string) => {
      const found = field(local);
      return found?.columnName ? ident(found.columnName) : undefined;
    };
    const person = column(h.person);
    const uses = column(h.uses);
    const per = typeof h.per === "string" ? { fixed: h.per } : { column: column(h.per.field) };
    const stateColumn = object.definition.states
      ? column(object.definition.states.field)
      : undefined;
    if (!person || !uses || (!per.fixed && !per.column)) continue;
    const bound = (local: string | undefined) => {
      const found = field(local);
      return found?.columnName
        ? { column: ident(found.columnName), date: found.type === "date" }
        : undefined;
    };
    statements.push(
      ...termsSyncStatements(
        {
          object: object.name,
          table: ident(object.tableName),
          person,
          uses,
          per: per.fixed ? { fixed: per.fixed } : { column: per.column as string },
          from: bound(h.from),
          until: bound(h.until),
          zone: h.zone ? column(h.zone) : undefined,
          live: h.live && stateColumn ? { column: stateColumn, states: h.live } : undefined,
          emptyIsUnlimited: h.emptyIsUnlimited === true,
          waitsForStaff: h.starts && h.from ? column(h.starts.on) : undefined,
        },
        "all",
        orgZone,
        now,
      ),
    );
  }
  return statements;
}
