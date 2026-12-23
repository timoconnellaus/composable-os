// record.brief (stage 104 step 18, ADR 1370): the few facts a screen says about a record it did not
// make, for a card on a board that a quote put there: what the record is called, where it stands,
// and for a quote or an invoice its amount and dates. A quote or an invoice is itself about
// something (a job), so that record's title and state come with it. Any object answers, by what it
// declares (its title, its states or stages, and its `brief`, ADR 1870: its number, its next
// appointment, the record it is really about), so the screen that asks names no pack.
import { type SqlBool, sql } from "kysely";
import { z } from "zod";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { recordRefSchema } from "../records/links.ts";
import { loadTimezone } from "../settings.ts";
import { visibleSource } from "../visibility/index.ts";
import type { AnyDb } from "./record-shape.ts";

/** The most records one call answers for: a board's page of cards. */
const BRIEFS_MAX = 200;

const factsSchema = z.object({
  object: z.string(),
  id: z.string(),
  /** What the object is called: "Job", "Quote". */
  label: z.string(),
  title: z.string().nullable(),
  /** Its state or its stage, in words; null for an object with neither. */
  state: z.object({ value: z.string(), label: z.string() }).nullable(),
  /** What people call it by ("J-1884"), when its object says which field that is. */
  number: z.string().nullable(),
  /** Its next appointment, not over yet, and who goes; `label` is what it is ("Visit"). */
  next: z
    .object({
      label: z.string(),
      startsAt: z.string(),
      zone: z.string().nullable(),
      who: z.array(z.string()),
    })
    .nullable(),
});
type Facts = z.infer<typeof factsSchema>;

export const recordBriefSchema = factsSchema.extend({
  /** A quote's or an invoice's total with tax, in the currency's smallest unit. */
  total: z.number().nullable(),
  currency: z.string().nullable(),
  /** The tax in that total by name ("GST"), "tax" when it has more than one; null for none. */
  tax: z.string().nullable(),
  sentAt: z.string().nullable(),
  acceptedAt: z.string().nullable(),
  validUntil: z.string().nullable(),
  dueOn: z.string().nullable(),
  /**
   * What it is for, when it is about another record: the job a quote prices. `as` is what that
   * record is to it, when its object says ("Last job"); `paid` the invoices paid for it.
   */
  about: factsSchema
    .extend({
      as: z.string().nullable(),
      paid: z
        .object({ total: z.number(), currency: z.string(), at: z.string().nullable() })
        .nullable(),
    })
    .nullable(),
});
export type RecordBrief = z.infer<typeof recordBriefSchema>;

interface Ref {
  object: string;
  id: string;
}
type Row = Record<string, unknown>;

const keyOf = (ref: Ref) => `${ref.object}:${ref.id}`;
const str = (value: unknown) => (value === null || value === undefined ? null : String(value));

/** The live rows the caller may read, by `object:id`; an unknown object has none. */
async function rowsOf(ctx: HandlerContext, refs: readonly Ref[]) {
  const ids = new Map<string, { object: ObjectDefinition; ids: Set<string> }>();
  for (const ref of refs) {
    const object = getObject(ref.object);
    if (!object) continue;
    const group = ids.get(ref.object) ?? { object, ids: new Set<string>() };
    group.ids.add(ref.id);
    ids.set(ref.object, group);
  }
  const rows = new Map<string, { object: ObjectDefinition; row: Row }>();
  await Promise.all(
    [...ids.values()].map(async ({ object, ids }) => {
      const found = await (ctx.db as AnyDb)
        .selectFrom(visibleSource(ctx, object))
        .selectAll()
        .where(sql<SqlBool>`id IN ${jsonList([...ids])}`)
        .execute();
      for (const row of found as Row[]) {
        rows.set(keyOf({ object: object.name, id: String(row.id) }), { object, row });
      }
    }),
  );
  return rows;
}

/** The tax on each quote and invoice, by `object:id`, as its taxed lines name it. */
async function taxOf(ctx: HandlerContext, refs: Iterable<Ref>) {
  const found = new Map<string, string>();
  const byKind = new Map<string, string[]>();
  for (const ref of refs) byKind.set(ref.object, [...(byKind.get(ref.object) ?? []), ref.id]);
  for (const [object, table, column] of [
    ["quote", "core_quote_line", "quote_id"],
    ["invoice", "core_invoice_line", "invoice_id"],
  ] as const) {
    const ids = byKind.get(object);
    if (!ids) continue;
    const lines = (await (ctx.db as AnyDb)
      .selectFrom(table)
      .select([column, "tax_label"])
      .distinct()
      .where(sql<SqlBool>`${sql.ref(column)} IN ${jsonList(ids)}`)
      .where("tax_rate", ">", 0)
      .execute()) as Row[];
    for (const line of lines) {
      const key = keyOf({ object, id: String(line[column]) });
      found.set(key, found.has(key) ? "tax" : (str(line.tax_label) ?? "tax"));
    }
  }
  return found;
}

const fieldValue = (object: ObjectDefinition, row: Row, name: string | undefined) => {
  const field = name ? object.fields.find((f) => f.name === name) : undefined;
  const column = field ? viewColumnOf(field) : null;
  return column ? str(row[column]) : null;
};

/** What titles a record: its object's title field, or a core object's own name. */
const titleOf = (object: ObjectDefinition, row: Row) =>
  object.titleField
    ? fieldValue(object, row, object.titleField)
    : str(row.name ?? row.display_name ?? row.title);

/** The field that says where a record stands, and the object of its stage when it has stages. */
function standing(object: ObjectDefinition): { field: string; stages: string | null } | null {
  if (object.stages) {
    const field = object.fields.find((f) => f.name === object.stages?.field);
    return field ? { field: field.name, stages: field.options?.to ?? null } : null;
  }
  const name = object.states?.field ?? (object.extension ? null : "state");
  return name && object.fields.some((f) => f.name === name) ? { field: name, stages: null } : null;
}

const columnOf = (object: ObjectDefinition, name: string) => {
  const field = object.fields.find((f) => f.name === name);
  return field ? viewColumnOf(field) : null;
};

/** `field IN (values)`, or no condition when none are listed. */
const among = (column: string | null, values: readonly string[] | undefined) =>
  column && values ? sql<SqlBool>`${sql.ref(column)} IN ${jsonList([...values])}` : null;

/** The next appointment of each record whose object declares them, by `object:id`. */
async function nextOf(
  ctx: HandlerContext,
  found: Iterable<{ object: ObjectDefinition; row: Row }>,
) {
  const byObject = new Map<string, { object: ObjectDefinition; ids: string[] }>();
  for (const { object, row } of found) {
    if (!object.brief?.next) continue;
    const group = byObject.get(object.name) ?? { object, ids: [] };
    group.ids.push(String(row.id));
    byObject.set(object.name, group);
  }
  const next = new Map<string, NonNullable<Facts["next"]>>();
  if (!byObject.size) return next;
  const { timezone: home } = await loadTimezone(ctx.db);
  for (const { object, ids } of byObject.values()) {
    const spec = object.brief?.next;
    const made = spec && getObject(spec.object);
    const by = made && columnOf(made, spec.by);
    const starts = made && columnOf(made, spec.starts);
    if (!spec || !made || !by || !starts) continue;
    const ends = spec.ends && columnOf(made, spec.ends);
    // One with no end is over once it starts.
    const over = ends
      ? sql<string>`coalesce(${sql.ref(ends)}, ${sql.ref(starts)})`
      : sql<string>`${sql.ref(starts)}`;
    const state = among(made.states ? columnOf(made, made.states.field) : null, spec.states);
    let soonest = (ctx.db as AnyDb)
      .selectFrom(visibleSource(ctx, made))
      .selectAll()
      .distinctOn(by)
      .where(sql<SqlBool>`${sql.ref(by)} IN ${jsonList(ids)}`)
      .where(over, ">", ctx.now)
      .where(starts, "is not", null)
      .orderBy(by)
      .orderBy(starts)
      .orderBy("id");
    if (state) soonest = soonest.where(state);
    const rows = (await soonest.execute()) as Row[];
    const who = await whoGoes(
      ctx,
      spec.who,
      rows.map((row) => String(row.id)),
    );
    for (const row of rows) {
      next.set(keyOf({ object: object.name, id: String(row[by]) }), {
        label: made.label,
        startsAt: new Date(row[starts] as string).toISOString(),
        zone: spec.zone ? (fieldValue(made, row, spec.zone) ?? home) : null,
        who: who.get(String(row.id)) ?? [],
      });
    }
  }
  return next;
}

/** The names of who goes to each appointment, whoever leads it first. */
async function whoGoes(
  ctx: HandlerContext,
  spec: NonNullable<NonNullable<ObjectDefinition["brief"]>["next"]>["who"],
  ids: readonly string[],
) {
  const names = new Map<string, string[]>();
  const place = spec && getObject(spec.object);
  const by = place && columnOf(place, spec.by);
  const user = place && columnOf(place, spec.user);
  if (!spec || !place || !by || !user || !ids.length) return names;
  const lead = spec.lead ? columnOf(place, spec.lead) : null;
  const state = among(place.states ? columnOf(place, place.states.field) : null, spec.states);
  let places = (ctx.db as AnyDb)
    .selectFrom(visibleSource(ctx, place))
    .selectAll()
    .where(sql<SqlBool>`${sql.ref(by)} IN ${jsonList([...ids])}`)
    .orderBy("id");
  if (state) places = places.where(state);
  const rows = (await places.execute()) as Row[];
  if (!rows.length) return names;
  const users = await ctx.db
    .selectFrom("core_user")
    .select(["id", "name"])
    .where(sql<SqlBool>`id IN ${jsonList(rows.map((row) => String(row[user])))}`)
    .execute();
  const nameOf = new Map(users.map((u) => [u.id, u.name]));
  const leads = (row: Row) => (lead && row[lead] ? 0 : 1);
  for (const row of rows.sort((a, b) => leads(a) - leads(b))) {
    const name = nameOf.get(String(row[user]));
    const at = String(row[by]);
    if (name) names.set(at, [...(names.get(at) ?? []), name]);
  }
  return names;
}

type Paid = NonNullable<NonNullable<RecordBrief["about"]>["paid"]>;

/**
 * What was paid for each record: the payments on its paid invoices, less any refunded, and when
 * the last was paid. Only those in the last one's currency are added up.
 */
async function paidFor(ctx: HandlerContext, refs: readonly Ref[]) {
  const paid = new Map<string, Paid>();
  const invoice = getObject("invoice");
  if (!refs.length || !invoice) return paid;
  const invoices = (await (ctx.db as AnyDb)
    .selectFrom(visibleSource(ctx, invoice))
    .select(["about_object", "about_id", "order_id", "currency"])
    .where(sql<SqlBool>`about_id IN ${jsonList(refs.map((ref) => ref.id))}`)
    .where("state", "=", "paid")
    .execute()) as Row[];
  const orders = await rowsOf(
    ctx,
    invoices.map((row) => ({ object: "order", id: String(row.order_id) })),
  );
  const payments = invoices.flatMap((row) => {
    const order = orders.get(keyOf({ object: "order", id: String(row.order_id) }))?.row;
    if (!order) return [];
    return {
      key: keyOf({ object: String(row.about_object), id: String(row.about_id) }),
      total: Number(order.paid) - Number(order.refunded),
      currency: String(row.currency),
      at: order.paid_at ? new Date(order.paid_at as string).toISOString() : null,
    };
  });
  payments.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  for (const { key, ...one } of payments) {
    const last = paid.get(key);
    if (!last) paid.set(key, one);
    else if (last.currency === one.currency) last.total += one.total;
  }
  return paid;
}

export const recordBrief = defineOperation({
  name: "record.brief",
  description:
    "What to say about records in a line or two: each one's title and where it stands (its " +
    "state or stage), its number and its next appointment when it has them, for a quote or an " +
    "invoice its total with tax and its dates, and the same of the record it is about (the job " +
    "a quote is for, the last job of work that is due), with what was paid for that one. A " +
    "record that is gone, or that the caller may not read, is left out. Read-only.",
  input: z.object({ records: z.array(recordRefSchema).max(BRIEFS_MAX) }),
  output: z.object({ items: z.array(recordBriefSchema) }),
  permission: "records:read",
  risk: "read",
  mcp: { expose: false },
  async handler(input, ctx) {
    const rows = await rowsOf(ctx, input.records);
    type About = Ref & { as: string | null };
    const mayBeAbout = new Map<string, About[]>();
    for (const [key, { object, row }] of rows) {
      const refs: About[] = [];
      for (const name of object.brief?.about ?? []) {
        const field = object.fields.find((f) => f.name === name);
        const to = field?.options?.to;
        const id = fieldValue(object, row, name);
        if (field && to && id) refs.push({ object: to, id, as: field.label });
      }
      const about = fieldValue(object, row, "aboutObject");
      const id = fieldValue(object, row, "aboutId");
      if (!object.extension && about && id) refs.push({ object: about, id, as: null });
      mayBeAbout.set(key, refs);
    }
    const found = await rowsOf(ctx, [...mayBeAbout.values()].flat());
    // The first that is there: a job in the Trash is not what the record is about.
    const aboutOf = new Map<string, About>();
    for (const [key, refs] of mayBeAbout) {
      const about = refs.find((ref) => found.has(keyOf(ref)));
      if (about) aboutOf.set(key, about);
    }
    const all = new Map([...rows, ...found]);

    // A stage is a record of its own: its name is what the state is called.
    const stageRefs: Ref[] = [];
    for (const { object, row } of all.values()) {
      const at = standing(object);
      const id = at?.stages ? fieldValue(object, row, at.field) : null;
      if (at?.stages && id) stageRefs.push({ object: at.stages, id });
    }
    const [stages, next, paid] = await Promise.all([
      rowsOf(ctx, stageRefs),
      nextOf(ctx, all.values()),
      // A quote's own amount says it: only what an extension's record is about is asked for.
      paidFor(
        ctx,
        [...aboutOf.values()].filter((ref) => ref.as !== null),
      ),
    ]);

    const factsOf = (ref: Ref): Facts | null => {
      const found = all.get(keyOf(ref));
      if (!found) return null;
      const { object, row } = found;
      const at = standing(object);
      const value = at ? fieldValue(object, row, at.field) : null;
      let label: string | null = null;
      if (at && value) {
        const stage = at.stages ? stages.get(keyOf({ object: at.stages, id: value })) : undefined;
        label = stage
          ? titleOf(stage.object, stage.row)
          : (object.fields
              .find((f) => f.name === at.field)
              ?.options?.choices?.find((c) => c.value === value)?.label ?? null);
      }
      return {
        object: ref.object,
        id: ref.id,
        label: object.label,
        title: titleOf(object, row),
        state: value && label ? { value, label } : null,
        number: fieldValue(object, row, object.brief?.number),
        next: next.get(keyOf(ref)) ?? null,
      };
    };

    const taxes = await taxOf(
      ctx,
      [...rows.values()].map(({ object, row }) => ({ object: object.name, id: String(row.id) })),
    );
    const items: RecordBrief[] = [];
    for (const key of new Set(input.records.map(keyOf))) {
      const found = rows.get(key);
      const facts = found && factsOf({ object: found.object.name, id: String(found.row.id) });
      if (!found || !facts) continue;
      // An extension's object may have a field of any of these names, meaning something else.
      const own = (name: string) =>
        found.object.extension ? null : fieldValue(found.object, found.row, name);
      const total = own("total");
      const about = aboutOf.get(key);
      const aboutFacts = about ? factsOf(about) : null;
      items.push({
        ...facts,
        total: total === null ? null : Number(total),
        currency: total === null ? null : own("currency"),
        tax: taxes.get(key) ?? null,
        sentAt: own("sentAt"),
        acceptedAt: own("acceptedAt"),
        validUntil: own("validUntil"),
        dueOn: own("dueOn"),
        about:
          about && aboutFacts
            ? { ...aboutFacts, as: about.as, paid: paid.get(keyOf(about)) ?? null }
            : null,
      });
    }
    return { items };
  },
});

export const recordBriefOperations = [recordBrief] as const;
