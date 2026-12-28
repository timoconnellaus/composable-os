// The shop's shelf as staff sell from it and count it, and "Tell me when it's back" (stage 185, ADRs
// 2450 to 2452). Counting itself is the host's (`stock.count`, `stock.adjust`), which only a person
// may call: a screen calls it as them, never a tool.
import { defineTool, OpsCallError, z } from "@composable-os/sdk";
import { LOAN } from "./hire.ts";
import { all, allOf, among, type Ctx, type HostRecord, is, num, text } from "./read.ts";
import { DELIVERY, ITEM, VARIANT } from "./tools.ts";

const id = z.string().min(1).max(64);
export const WANTED = "shop.wanted";

const placeOut = z.object({ object: z.string(), id: z.string(), place: z.string().nullable() });
const shelfRow = z.object({
  id: z.string().describe("The variant: what order.quote, order.start and stock.count take"),
  name: z.string(),
  itemId: z.string(),
  item: z.string(),
  category: z.string().nullable(),
  picture: z.object({ media: z.string(), alt: z.string() }).nullable(),
  version: z.string().nullable().describe("Large / Black; null for an item with one version"),
  barcode: z.string().nullable(),
  price: z.number().nullable(),
  whereSold: z.enum(["both", "online", "in_person"]),
  counted: z.boolean(),
  onHand: z.number().nullable().describe("How many there are, here when a location was asked for"),
  held: z.number().nullable().describe("How many somebody is paying for now"),
  available: z.number().nullable(),
  soldOut: z.boolean().describe("Counted, and none are left to sell"),
  tellAt: z.number().nullable().describe("Staff are told at this many left"),
  low: z.boolean(),
  waiting: z.number().describe("How many people asked to be told when it is back"),
  correct: placeOut.nullable().describe("What stock.adjust takes to correct the count shown"),
});

interface StockNow {
  counted?: boolean;
  onHand?: number;
  held?: number;
  available?: number;
  here?: { object: string; id: string; place: string | null; onHand: number };
}

/** How many counts are read at once. */
const AT_ONCE = 8;

async function stockOf(ctx: Ctx, ids: readonly string[], location: string | undefined) {
  const out = new Map<string, StockNow>();
  for (let at = 0; at < ids.length; at += AT_ONCE) {
    const group = ids.slice(at, at + AT_ONCE);
    const found = await Promise.all(
      group.map((variant) =>
        ctx.ops.call<StockNow>("stock.get", {
          object: VARIANT,
          id: variant,
          ...(location ? { location } : {}),
        }),
      ),
    );
    for (const [i, stock] of found.entries()) out.set(group[i] as string, stock);
  }
  return out;
}

export const shelf = defineTool({
  description:
    "What the shop sells, one row for each version of each published item: its price, and when it is " +
    "counted how many there are, how many somebody is paying for, and whether it is low. With " +
    "`location`, what that location has. For the desk's sale and the Count screen. Read-only.",
  input: z.object({
    location: id.optional(),
    sale: z.boolean().optional().describe("Only what is sold in person, for a sale at the desk"),
  }),
  output: z.object({
    rows: z.array(shelfRow),
    currency: z.string().nullable(),
    takeNow: z
      .string()
      .nullable()
      .describe('With `sale`: the "Take it now" option an order made at the desk names'),
  }),
  risk: "read",
  permission: ["shop:read", "shop:stock"],
  grantLiftsRoleLimits: true,
  async handler(input, ctx) {
    const items = await all(ctx, "record.list", ITEM, {
      filter: {
        and: [
          is("publishState", "published"),
          ...(input.sale ? [among("whereSold", ["both", "in_person"])] : []),
        ],
      },
      sort: { field: "name", direction: "asc" },
    });
    const variants = await allOf(
      ctx,
      "record.list",
      VARIANT,
      "item",
      items.map((i) => i.id),
      [is("state", "active")],
    );
    const ids = variants.map((v) => v.id);
    const [stock, waiting, here, options] = await Promise.all([
      stockOf(ctx, ids, input.location),
      // The stockroom role reads nobody's records: it is told no number here.
      allOf(ctx, "record.list", WANTED, "variant", ids, [is("state", "waiting")]).catch((error) => {
        if (error instanceof OpsCallError && error.code === "forbidden") return [];
        throw error;
      }),
      input.sale
        ? all(ctx, "record.list", DELIVERY, {
            filter: { and: [is("kind", "here"), is("active", true)] },
          })
        : [],
      ctx.ops.call<{ currency: string | null }>("lend.options", { object: LOAN }),
    ]);
    const rows = items.flatMap((item) => {
      const own = variants
        .filter((v) => v.values.item === item.id)
        .sort((a, b) => (a.id < b.id ? -1 : 1));
      return own.map((v) => rowOf(item, v, own.length > 1, stock.get(v.id) ?? {}, waiting));
    });
    return { rows, currency: options.currency, takeNow: here[0]?.id ?? null };
  },
});

function rowOf(
  item: HostRecord,
  variant: HostRecord,
  several: boolean,
  stock: StockNow,
  waiting: readonly HostRecord[],
): z.infer<typeof shelfRow> {
  const v = variant.values;
  const image = item.values.image as { media?: unknown; alt?: unknown } | null;
  const counted = stock.counted === true;
  const onHand = counted ? (stock.here?.onHand ?? stock.onHand ?? 0) : null;
  const tellAt = num(v.reorderAt);
  const version = [v.option1, v.option2, v.option3].flatMap((o) => text(o) ?? []).join(" / ");
  return {
    id: variant.id,
    name: text(v.name) ?? "",
    itemId: item.id,
    item: text(item.values.name) ?? "",
    category: text(item.values.category),
    picture:
      image && typeof image.media === "string"
        ? { media: image.media, alt: text(image.alt) ?? "" }
        : null,
    version: several ? version || text(v.name) : null,
    barcode: text(v.barcode),
    price: num(v.price),
    whereSold: (text(item.values.whereSold) as "both" | null) ?? "both",
    counted,
    onHand,
    held: counted ? (stock.held ?? 0) : null,
    available: counted ? (stock.available ?? 0) : null,
    soldOut: counted && (stock.available ?? 0) <= 0,
    tellAt,
    low: counted && tellAt !== null && (onHand ?? 0) <= tellAt,
    waiting: waiting.filter((w) => w.values.variant === variant.id).length,
    correct:
      counted && stock.here
        ? { object: stock.here.object, id: stock.here.id, place: stock.here.place }
        : null,
  };
}

export const tellMe = defineTool({
  description:
    "Tell the signed-in customer when something sold out is back, or stop. They are told once, and " +
    "nothing is kept for them.",
  input: z.object({ variant: id, on: z.boolean() }),
  output: z.object({ on: z.boolean() }),
  risk: "write",
  audiences: ["customer"],
  async handler(input, ctx) {
    const [now] = await all(ctx, "my.list", WANTED, {
      filter: { and: [is("variant", input.variant), is("state", "waiting")] },
    });
    if (input.on && !now) {
      await ctx.ops.call("my.create", { object: WANTED, values: { variant: input.variant } });
    }
    if (!input.on && now) {
      await ctx.ops.call("my.update", {
        object: WANTED,
        id: now.id,
        values: { state: "stopped" },
      });
    }
    return { on: input.on };
  },
});

export const wantedMine = defineTool({
  description: "What the signed-in customer asked to be told about when it is back. Read-only.",
  input: z.object({}),
  output: z.object({ variants: z.array(z.string()) }),
  risk: "read",
  audiences: ["customer"],
  async handler(_input, ctx) {
    const found = await all(ctx, "my.list", WANTED, { filter: is("state", "waiting") });
    return { variants: found.flatMap((w) => text(w.values.variant) ?? []) };
  },
});
