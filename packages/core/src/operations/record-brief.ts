// record.brief (stage 104 step 18, ADR 1370): the few facts a screen says about a record it did not
// make, for a card on a board that a quote put there: what the record is called, where it stands,
// and for a quote or an invoice its amount and dates. A quote or an invoice is itself about
// something (a job), so that record's title and state come with it. Any object answers, by what it
// declares (its title, its states or stages), so the screen that asks names no pack.
import { type SqlBool, sql } from "kysely";
import { z } from "zod";
import { getObject } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { jsonList } from "../records/common.ts";
import { recordRefSchema } from "../records/links.ts";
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
  /** What it is for, when it is about another record: the job a quote prices. */
  about: factsSchema.nullable(),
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

export const recordBrief = defineOperation({
  name: "record.brief",
  description:
    "What to say about records in a line or two: each one's title and where it stands (its " +
    "state or stage), for a quote or an invoice its total with tax and its dates, and the " +
    "title and standing of the record that a quote or an invoice is about (a job). A record " +
    "that is gone, or that the caller may not read, is left out. Read-only.",
  input: z.object({ records: z.array(recordRefSchema).max(BRIEFS_MAX) }),
  output: z.object({ items: z.array(recordBriefSchema) }),
  permission: "records:read",
  risk: "read",
  mcp: { expose: false },
  async handler(input, ctx) {
    const rows = await rowsOf(ctx, input.records);
    const aboutOf = new Map<string, Ref>();
    for (const [key, { object, row }] of rows) {
      const about = fieldValue(object, row, "aboutObject");
      const id = fieldValue(object, row, "aboutId");
      if (!object.extension && about && id) aboutOf.set(key, { object: about, id });
    }
    const all = new Map([...rows, ...(await rowsOf(ctx, [...aboutOf.values()]))]);

    // A stage is a record of its own: its name is what the state is called.
    const stageRefs: Ref[] = [];
    for (const { object, row } of all.values()) {
      const at = standing(object);
      const id = at?.stages ? fieldValue(object, row, at.field) : null;
      if (at?.stages && id) stageRefs.push({ object: at.stages, id });
    }
    const stages = await rowsOf(ctx, stageRefs);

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
      items.push({
        ...facts,
        total: total === null ? null : Number(total),
        currency: total === null ? null : own("currency"),
        tax: taxes.get(key) ?? null,
        sentAt: own("sentAt"),
        acceptedAt: own("acceptedAt"),
        validUntil: own("validUntil"),
        dueOn: own("dueOn"),
        about: about ? factsOf(about) : null,
      });
    }
    return { items };
  },
});

export const recordBriefOperations = [recordBrief] as const;
