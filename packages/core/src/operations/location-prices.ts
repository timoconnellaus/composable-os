// Every price a location may have its own of, side by side (stage 168, ADR 2283): what a business
// opening a second location goes down to say "$27 a week here". The prices are the ones the host
// charges by (`sellable.price`, a plan's prices, the price a held record is started for), so
// nothing here names a pack. Each is changed with location.values.set, as on its own page.
import { sql } from "kysely";
import { z } from "zod";
import { NotFoundError } from "../errors.ts";
import { getObject, listObjects } from "../fields/index.ts";
import type { ObjectDefinition } from "../fields/types.ts";
import { byLocationFields, everyValue } from "../locations/values.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { loadOrderCurrency } from "../orders/settings.ts";
import { type AnyRow, visibleSource } from "../visibility/index.ts";
import { locationSeen } from "./location.ts";

/** The most prices of one kind the page lists. */
const PRICES_MAX = 200;

interface PriceField {
  object: ObjectDefinition;
  field: string;
  /** For a plan's prices: the relation to the plan, and the plan's object. */
  plan?: { link: string; object: ObjectDefinition };
}

/** Where a path of relations from `object` ends: "class.classType.dropInPrice" on a class type. */
function endOf(object: ObjectDefinition, path: string): PriceField | null {
  const parts = path.split(".");
  let at: ObjectDefinition | undefined = object;
  for (const link of parts.slice(0, -1)) {
    const to: string | undefined = at?.fields.find((f) => f.name === link)?.options?.to;
    at = to ? getObject(to) : undefined;
  }
  return at ? { object: at, field: parts.at(-1) as string } : null;
}

/** The price fields a location may differ in, each once, in the order the objects stand. */
function priceFields(): PriceField[] {
  const found = new Map<string, PriceField>();
  for (const object of listObjects()) {
    const s = object.sellable;
    if (!s) continue;
    const prices = s.recurring?.prices;
    const priceObject = prices && getObject(prices.object);
    const candidates = priceObject
      ? [{ object: priceObject, field: prices.amount, plan: { link: prices.plan, object } }]
      : [endOf(object, s.price), s.moves?.price?.field ? endOf(object, s.moves.price.field) : null];
    for (const c of candidates) {
      if (c && byLocationFields(c.object).includes(c.field)) {
        found.set(`${c.object.name} ${c.field}`, c);
      }
    }
  }
  return [...found.values()];
}

const columnOf = (object: ObjectDefinition, name: string) =>
  object.fields.find((f) => f.name === name)?.column;

const titleOf = (object: ObjectDefinition, row: AnyRow | undefined): string => {
  const column = columnOf(object, object.titleField ?? "");
  return String((column && row?.[column]) ?? "");
};

async function rowsOf(ctx: HandlerContext, object: ObjectDefinition): Promise<AnyRow[]> {
  return ctx.db
    .selectFrom(visibleSource(ctx, object))
    .selectAll()
    .orderBy(sql`id`)
    .limit(PRICES_MAX)
    .execute();
}

export const locationPrices = defineOperation({
  name: "location.prices",
  description:
    "Every price a location can have its own of (a plan's, a pass's, a drop-in's), with the usual " +
    "price and this location's own (null: the same). Amounts in the major unit of `currency`. " +
    "Change one with location.values.set. People pay the price of their home location; what is " +
    "paid by the visit is the price of where the visit is. Read-only.",
  input: z.object({ location: z.string().min(1).max(64) }),
  output: z.object({
    currency: z.string().nullable(),
    items: z.array(
      z.object({
        object: z.string(),
        id: z.string(),
        field: z.string(),
        group: z.string().describe("What it is a price of, as its list is called: Plans, Passes"),
        title: z.string(),
        detail: z.string().nullable().describe("Which of a plan's prices it is"),
        usual: z.number(),
        here: z.number().nullable().describe("This location's own; null: the usual one"),
      }),
    ),
  }),
  permission: "settings:manage",
  risk: "read",
  mcp: { idempotent: true },
  async handler(input, ctx) {
    if (!(await locationSeen(ctx, input.location))) {
      throw new NotFoundError("location", input.location);
    }
    const items = [];
    for (const { object, field, plan } of priceFields()) {
      const column = columnOf(object, field);
      if (!column) continue;
      const rows = await rowsOf(ctx, object);
      if (!rows.length) continue;
      const own = new Map(
        (
          await everyValue(
            ctx.db,
            object.name,
            rows.map((r) => String(r.id)),
          )
        )
          .filter((v) => v.location === input.location && v.field === field)
          .map((v) => [v.record, Number(v.value)]),
      );
      const plans = new Map(
        plan ? (await rowsOf(ctx, plan.object)).map((r) => [String(r.id), r]) : [],
      );
      const link = plan ? columnOf(object, plan.link) : undefined;
      for (const row of rows) {
        const usual = row[column];
        if (usual === null || usual === undefined || usual === "") continue;
        const of = plan && link ? plans.get(String(row[link])) : undefined;
        // A price whose plan is gone is nobody's to set.
        if (plan && !of) continue;
        items.push({
          object: object.name,
          id: String(row.id),
          field,
          group: (plan?.object ?? object).plural ?? (plan?.object ?? object).label,
          title: titleOf(plan?.object ?? object, of ?? row),
          detail: plan ? titleOf(object, row) || null : null,
          usual: Number(usual),
          here: own.get(String(row.id)) ?? null,
        });
      }
    }
    return { currency: await loadOrderCurrency(ctx.db), items };
  },
});

export const locationPriceOperations = [locationPrices] as const;
