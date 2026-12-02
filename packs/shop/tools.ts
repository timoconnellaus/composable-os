// The Shop's tools: the staff's (stage 37, step 5) and the two a shop page reads (stage 84 step
// 1, at the end). They become operations x.shop.<tool>, run in the
// sandbox, and reach the host only through ctx.ops. None of them holds a rule: prices, where a
// thing is sold, stock, postage and which moves a shipment may make are all the host's. A tool
// asks, and reports what the host answered.
import { defineTool, type ExtensionContext, OpsCallError, z } from "@composable-os/sdk";
import { type StockShown, toItemOnSale } from "./shape.ts";

export const ITEM = "shop.item";
export const VARIANT = "shop.variant";
export const SHIPMENT = "shop.shipment";

/** A record as record.get and record.list return it. */
export interface HostRecord {
  id: string;
  title: string | null;
  values: Record<string, unknown>;
  createdAt?: string | null;
}

const text = (value: unknown): string | null =>
  value === null || value === undefined || value === "" ? null : String(value);
const num = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

// --- Stock levels --------------------------------------------------------------------------------

const stockRow = z.object({
  variantId: z.string(),
  variant: z.string().nullable(),
  itemId: z.string().nullable(),
  item: z.string().nullable(),
  category: z.string().nullable(),
  onHand: z.number().describe("On the shelf now: opening, received and returned, less sold"),
  held: z.number().describe("Held by orders being paid for"),
  available: z.number().describe("On hand less held: what can still be sold"),
  reorderAt: z.number().nullable(),
  reorderQty: z.number().nullable(),
  low: z.boolean().describe("On hand is at or below the reorder level"),
  supplierId: z.string().nullable(),
  supplier: z.string().nullable(),
});

/** The most variants one call lists. */
export const STOCK_LEVELS_LIMIT = 200;

export const stockLevels = defineTool({
  description:
    "The stock of the shop's active variants: on hand, held by orders being paid for, available, " +
    "the reorder level and quantity, and the usual supplier, lowest first. Use lowOnly for " +
    "'what's low?' (on hand at or below the reorder level), and category or supplierId to narrow " +
    "it. Numbers are the host's, kept from the stock ledger; this changes nothing. Read-only.",
  input: z.object({
    lowOnly: z.boolean().optional().describe("Only variants at or below their reorder level"),
    category: z.string().max(80).optional().describe("Only items of this category"),
    supplierId: z.string().max(64).optional().describe("Only variants this organisation supplies"),
  }),
  output: z.object({ variants: z.array(stockRow), truncated: z.boolean() }),
  risk: "read",
  // Staff who read the stock (a grant for a desk or coach account) and the stockroom role.
  permission: ["shop:read", "shop:stock"],
  // The stockroom role holds no limit (today's records, a team) that a grant could lift.
  grantLiftsRoleLimits: true,
  async handler(input, ctx) {
    const where = ["v.state = 'active'"];
    const params: unknown[] = [];
    if (input.lowOnly) where.push("v.reorder_at IS NOT NULL AND v._stk_on_hand <= v.reorder_at");
    if (input.category) {
      where.push("i.category = ?");
      params.push(input.category);
    }
    if (input.supplierId) {
      where.push("v.supplier = ?");
      params.push(input.supplierId);
    }
    const result = await ctx.ops.call<{ rows: Record<string, unknown>[] }>("query.sql", {
      sql:
        "SELECT v.id AS variant_id, v.name AS variant, i.id AS item_id, i.name AS item, " +
        "i.category AS category, v._stk_on_hand AS on_hand, v._stk_held AS held, " +
        "v._stk_available AS available, v.reorder_at AS reorder_at, v.reorder_qty AS reorder_qty, " +
        "o.id AS supplier_id, o.name AS supplier " +
        "FROM rec_x_shop_variant v LEFT JOIN rec_x_shop_item i ON i.id = v.item " +
        "LEFT JOIN rec_organisation o ON o.id = v.supplier " +
        `WHERE ${where.join(" AND ")} ` +
        "ORDER BY (v.reorder_at IS NOT NULL AND v._stk_on_hand <= v.reorder_at) DESC, " +
        `v._stk_available ASC, v.name ASC LIMIT ${STOCK_LEVELS_LIMIT + 1}`,
      params,
    });
    const rows = result.rows.slice(0, STOCK_LEVELS_LIMIT);
    return {
      truncated: result.rows.length > STOCK_LEVELS_LIMIT,
      variants: rows.map((row) => {
        const onHand = Number(row.on_hand ?? 0);
        const reorderAt = num(row.reorder_at);
        return {
          variantId: String(row.variant_id),
          variant: text(row.variant),
          itemId: text(row.item_id),
          item: text(row.item),
          category: text(row.category),
          onHand,
          held: Number(row.held ?? 0),
          available: Number(row.available ?? 0),
          reorderAt,
          reorderQty: num(row.reorder_qty),
          low: reorderAt !== null && onHand <= reorderAt,
          supplierId: text(row.supplier_id),
          supplier: text(row.supplier),
        };
      }),
    };
  },
});

// --- Shipments -----------------------------------------------------------------------------------

const shipmentLine = z.object({
  name: z.string().describe("What was bought, as the order line reads"),
  quantity: z.number(),
  picture: z
    .object({ media: z.string(), alt: z.string() })
    .nullable()
    .describe("The item's first picture (the media library's id), if it has one"),
});
type ShipmentLine = z.infer<typeof shipmentLine>;

const shipmentOutput = z.object({
  id: z.string(),
  name: z.string().nullable(),
  orderId: z.string().nullable(),
  kind: z.string().nullable().describe("post or collect"),
  state: z.string().nullable(),
  courier: z.string().nullable().describe("Who carries it, once sent"),
  tracking: z.string().nullable(),
  collectAt: z.string().nullable(),
  buyerId: z.string().nullable(),
  buyer: z.string().nullable().describe("The buyer's name, if they are a Person"),
  createdAt: z.string().nullable(),
  waitingSince: z
    .string()
    .nullable()
    .describe("When it started waiting: when the order was paid and the shipment made"),
  lines: z
    .array(shipmentLine)
    .describe("The goods in its order, to pack: empty when the order cannot be read"),
});
type ShipmentOut = z.infer<typeof shipmentOutput>;

async function personName(ctx: ExtensionContext, id: string | null): Promise<string | null> {
  if (!id) return null;
  try {
    const person = await ctx.ops.call<{ displayName?: string | null; name?: string | null }>(
      "person.get",
      { id },
    );
    return text(person.displayName ?? person.name);
  } catch (error) {
    if (error instanceof OpsCallError && error.code === "not_found") return null;
    throw error;
  }
}

function describe(
  record: HostRecord,
  buyer: string | null,
  lines: ShipmentLine[] = [],
): ShipmentOut {
  const v = record.values;
  const made = text(record.createdAt) ?? text(v.createdAt);
  return {
    id: record.id,
    name: text(v.name) ?? record.title,
    orderId: text(v.order),
    kind: text(v.kind),
    state: text(v.state),
    courier: text(v.courier),
    tracking: text(v.tracking),
    collectAt: text(v.collectAt),
    buyerId: text(v.buyer),
    buyer,
    createdAt: made,
    waitingSince: made,
    lines,
  };
}

/** A read the caller may not make, or of something gone: the list is shown without it. */
const unreadable = (error: unknown) =>
  error instanceof OpsCallError && ["not_found", "forbidden"].includes(error.code);

/** An order's line, as order.get gives it (the parts read here). */
interface OrderLine {
  object: string;
  recordId: string;
  title: string;
  quantity: number;
  position?: number;
}

/**
 * The goods of each shipment's order, to pack: the order's lines of the shop's variants (never
 * its postage), each with its item's first picture. Read from the host as the caller: an order,
 * a variant or an item the caller may not read leaves the lines, or the picture, out.
 */
async function linesOf(
  ctx: ExtensionContext,
  shipments: readonly HostRecord[],
): Promise<Map<string, ShipmentLine[]>> {
  const goods = new Map<string, OrderLine[]>();
  for (const orderId of new Set(shipments.map((s) => text(s.values.order)))) {
    if (!orderId) continue;
    try {
      const order = await ctx.ops.call<{ lines: OrderLine[] }>("order.get", { id: orderId });
      goods.set(
        orderId,
        order.lines
          .filter((line) => line.object === VARIANT)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0)),
      );
    } catch (error) {
      if (!unreadable(error)) throw error;
    }
  }
  const byId = async (object: string, ids: string[]) => {
    const found = new Map<string, HostRecord>();
    if (!ids.length) return found;
    try {
      const page = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
        object,
        filter: { field: "id", op: "in", value: ids },
        limit: 200,
      });
      for (const record of page.items) found.set(record.id, record);
    } catch (error) {
      if (!unreadable(error)) throw error;
    }
    return found;
  };
  const all = [...goods.values()].flat();
  const variants = await byId(
    VARIANT,
    [...new Set(all.map((line) => line.recordId))].slice(0, 200),
  );
  const items = await byId(
    ITEM,
    [...new Set([...variants.values()].map((v) => text(v.values.item)))]
      .filter((id): id is string => Boolean(id))
      .slice(0, 200),
  );
  const out = new Map<string, ShipmentLine[]>();
  for (const [orderId, lines] of goods) {
    out.set(
      orderId,
      lines.map((line) => {
        const item = items.get(text(variants.get(line.recordId)?.values.item) ?? "");
        const [picture] = item ? toItemOnSale(item, []).pictures : [];
        return { name: line.title, quantity: line.quantity, picture: picture ?? null };
      }),
    );
  }
  return out;
}

/** The most shipments one call lists. */
export const SHIPMENTS_LIMIT = 100;

export const shipmentsToSend = defineTool({
  description:
    "What paid online orders have left to do: shipments to pack, packed ones to send or have " +
    "ready, and those waiting to be collected, oldest first, with the buyer's name, the kind " +
    "(post or collect), where to collect, the courier and tracking reference, when each " +
    "started waiting, and the goods in its order to pack (name, quantity and the item's " +
    "picture). Read-only.",
  input: z.object({
    state: z
      .enum(["to_pack", "packed", "ready"])
      .optional()
      .describe("Only shipments in this state; left out, all three"),
  }),
  output: z.object({ shipments: z.array(shipmentOutput) }),
  risk: "read",
  permission: "shop:fulfil",
  async handler(input, ctx) {
    const states = input.state ? [input.state] : ["to_pack", "packed", "ready"];
    const page = await ctx.ops.call<{ items: HostRecord[] }>("record.list", {
      object: SHIPMENT,
      filter: { field: "state", op: "in", value: states },
      sort: { field: "createdAt", direction: "asc" },
      limit: SHIPMENTS_LIMIT,
    });
    const names = new Map<string, string | null>();
    for (const record of page.items) {
      const buyer = text(record.values.buyer);
      if (buyer && !names.has(buyer)) names.set(buyer, await personName(ctx, buyer));
    }
    const lines = await linesOf(ctx, page.items);
    return {
      shipments: page.items.map((record) => {
        const buyer = text(record.values.buyer);
        return describe(
          record,
          buyer ? (names.get(buyer) ?? null) : null,
          lines.get(text(record.values.order) ?? "") ?? [],
        );
      }),
    };
  },
});

const moveOutput = z.object({
  moved: z.boolean(),
  message: z.string(),
  shipment: shipmentOutput,
});

/**
 * Moves a shipment from the state it is in now to `to`, with `values`. The move is made from a
 * current read (ADR 0437): `from` is what was read, so two people marking the same shipment at
 * once make it once and the other is told. Which moves exist is the host's (the shipment's
 * states); a move it does not declare is refused there, not here.
 */
async function move(
  ctx: ExtensionContext,
  id: string,
  to: string,
  values: Record<string, unknown>,
  done: string,
): Promise<z.infer<typeof moveOutput>> {
  const current = await ctx.ops.call<HostRecord>("record.get", { object: SHIPMENT, id });
  const from = text(current.values.state);
  if (from === to) {
    return {
      moved: false,
      message: `Already ${label(to)}.`,
      shipment: describe(current, await personName(ctx, text(current.values.buyer))),
    };
  }
  try {
    const after = await ctx.ops.call<HostRecord>("record.update", {
      object: SHIPMENT,
      id,
      ...(from ? { from } : {}),
      values: { ...values, state: to },
    });
    return {
      moved: true,
      message: done,
      shipment: describe(after, await personName(ctx, text(after.values.buyer))),
    };
  } catch (error) {
    // Moved by someone else meanwhile, or a move the shipment's states do not allow from here.
    if (!(error instanceof OpsCallError) || !["conflict", "invalid_input"].includes(error.code)) {
      throw error;
    }
    const now = await ctx.ops.call<HostRecord>("record.get", { object: SHIPMENT, id });
    return {
      moved: false,
      message: `Not changed: the shipment is ${label(text(now.values.state))}. ${error.message}`,
      shipment: describe(now, await personName(ctx, text(now.values.buyer))),
    };
  }
}

function label(state: string | null): string {
  switch (state) {
    case "to_pack":
      return "to pack";
    case "ready":
      return "ready to collect";
    default:
      return state ?? "unknown";
  }
}

const shipmentId = z.string().min(1).max(64).describe("The shipment's id");

export const markPacked = defineTool({
  description:
    "Mark a shipment packed: its goods are boxed and waiting to be sent or collected. Safe to " +
    "call twice; two people at once: one marks it, the other is told.",
  input: z.object({ shipmentId }),
  output: moveOutput,
  risk: "write",
  permission: "shop:fulfil",
  recordAction: {
    object: SHIPMENT,
    label: "Mark packed",
    idInput: "shipmentId",
    hideWhen: { field: "state", values: ["packed", "sent", "ready", "collected", "void"] },
  },
  handler: (input, ctx) =>
    move(ctx, input.shipmentId, "packed", { packedAt: new Date().toISOString() }, "Packed."),
});

export const undoPacked = defineTool({
  description:
    "Take back 'packed' on a shipment marked packed by mistake: it is to pack again. Only a " +
    "packed shipment; one already sent, ready or collected is not changed, and the answer says " +
    "what it is now.",
  input: z.object({ shipmentId }),
  output: moveOutput,
  risk: "write",
  permission: "shop:fulfil",
  handler: (input, ctx) =>
    move(ctx, input.shipmentId, "to_pack", { packedAt: null }, "To pack again."),
});

export const markSent = defineTool({
  description:
    "Mark a posted shipment sent, with the courier and the tracking reference if there are " +
    "any. It cannot be undone. The buyer sees the state, the courier and the reference on their " +
    "own shipments.",
  input: z.object({
    shipmentId,
    courier: z.string().trim().max(80).optional().describe("Who carries it: Australia Post"),
    tracking: z.string().max(200).optional().describe("The carrier's tracking reference"),
  }),
  output: moveOutput,
  risk: "write",
  permission: "shop:fulfil",
  recordAction: {
    object: SHIPMENT,
    label: "Mark sent",
    idInput: "shipmentId",
    hideWhen: { field: "kind", values: ["collect"] },
  },
  handler: (input, ctx) =>
    move(
      ctx,
      input.shipmentId,
      "sent",
      {
        sentAt: new Date().toISOString(),
        ...(input.courier ? { courier: input.courier } : {}),
        ...(input.tracking ? { tracking: input.tracking } : {}),
      },
      "Sent.",
    ),
});

export const markReady = defineTool({
  description:
    "Mark a shipment to collect as ready: its goods are waiting where the buyer collects them.",
  input: z.object({ shipmentId }),
  output: moveOutput,
  risk: "write",
  permission: "shop:fulfil",
  recordAction: {
    object: SHIPMENT,
    label: "Ready to collect",
    idInput: "shipmentId",
    hideWhen: { field: "kind", values: ["post"] },
  },
  handler: (input, ctx) =>
    move(
      ctx,
      input.shipmentId,
      "ready",
      { readyAt: new Date().toISOString() },
      "Ready to collect.",
    ),
});

export const markCollected = defineTool({
  description: "Mark a ready shipment collected: the buyer has picked it up. It cannot be undone.",
  input: z.object({ shipmentId }),
  output: moveOutput,
  risk: "write",
  permission: "shop:fulfil",
  recordAction: {
    object: SHIPMENT,
    label: "Mark collected",
    idInput: "shipmentId",
    hideWhen: { field: "state", values: ["to_pack", "packed", "sent", "collected", "void"] },
  },
  handler: (input, ctx) =>
    move(
      ctx,
      input.shipmentId,
      "collected",
      { collectedAt: new Date().toISOString() },
      "Collected.",
    ),
});

// --- On sale: what a shop page, an item page and a checkout read (stage 84 step 1, ADR 1042) -----
//
// The two tools the public and customers may call. Which items and variants are public is the
// visibility seam's (a published item, an active variant of one, ADR 0689); what a buyer is told
// of stock is `stock.get`'s; the item is laid out by `toItemOnSale` (shape.ts), the one function
// the editor's preview uses too. Prices and postage are shown as published: every order is priced
// again by the host (`order.quote`, `order.start`). The basket and the checkout call the host's
// own `order.quote`, `order.start` and `order.checkout`: the Shop opens no buying tool.

export const DELIVERY = "shop.delivery";

/** A page of records as public.list returns it, with the currency of a sellable object's. */
interface PublicPage {
  items: { id: string; values: Record<string, unknown> }[];
  nextCursor?: string | null;
  currency?: string | null;
}

/** Sold online: the online shop's items (an item sold only at the desk is "At the gym"'s). */
const ONLINE = ["online", "both"];
/** The ways an online order reaches its buyer: posted or collected (take it now is at the gym). */
const ONLINE_DELIVERY = ["post", "collect"];
/** The most variants of one item read. An item has a handful (three sizes in two colours). */
const VARIANTS_PER_ITEM = 100;

const stockShown = z.object({
  status: z.enum(["in_stock", "low", "sold_out"]),
  available: z
    .number()
    .optional()
    .describe("How many can be bought now: only when the variant shows a count"),
});

const shopPicture = z.object({ media: z.string(), alt: z.string() });

const itemOnSale = z.object({
  id: z.string(),
  name: z.string().nullable(),
  slug: z.string().nullable().describe("Its address on the site: /shop/<slug>"),
  description: z.unknown().describe("Rich text (the platform's document), or null"),
  category: z.string().nullable(),
  pictures: z.array(shopPicture).describe("Up to three, in order; the first is the tile's"),
  options: z
    .array(z.object({ name: z.string(), values: z.array(z.string()) }))
    .describe("What a buyer chooses (Size, Colour) and the values offered"),
  variants: z.array(
    z.object({
      id: z.string().describe("The variant: what order.quote and order.start take"),
      name: z.string().nullable(),
      values: z.array(z.string().nullable()).describe("Its value of each option, in order"),
      price: z.number().nullable().describe("In the major unit of `currency`"),
      maxPerOrder: z.number().nullable().describe("The most one order may hold; null: 10"),
      stock: stockShown,
    }),
  ),
  priceFrom: z.number().nullable().describe("The lowest variant price, for a tile's From"),
  priceTo: z.number().nullable(),
  currency: z
    .string()
    .nullable()
    .describe("The currency the prices are in: the deployment's one, from the host"),
  stock: stockShown.describe("Sold out when every variant is"),
});

export const itemsOnSale = defineTool({
  description:
    "The shop's items on sale online, by name: each published item sold online (or online and " +
    "in person) with its pictures, description, category, the options a buyer picks from and " +
    "its active variants, each with its price (major unit of `currency`), most per order and " +
    "whether it is in stock, as the variant may tell. Pass `slug` (or `item`) for one item's " +
    "page, `category` for one category. Only what the public may read: a draft or unpublished " +
    "item, a retired variant and an item sold only in person are not here. Prices are shown as " +
    "published; order.quote prices a basket. Read-only.",
  input: z.object({
    slug: z.string().min(1).max(200).optional().describe("Only the item at this address"),
    item: z.string().min(1).max(64).optional().describe("Only this item (its record id)"),
    category: z.string().min(1).max(80).optional().describe("Only items of this category"),
    limit: z.number().int().min(1).max(50).default(24),
    cursor: z.string().max(1000).optional().describe("nextCursor from the page before"),
  }),
  output: z.object({
    items: z.array(itemOnSale),
    categories: z
      .array(z.string())
      .describe("The categories of the items on this page, for a shop page's filter"),
    nextCursor: z.string().nullable(),
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(input, ctx) {
    // The seam decides which items and fields (a published item's published version); the tool
    // asks only for the online shop's, and for one address, id or category when given.
    const and: { field: string; op: string; value: unknown }[] = [
      { field: "whereSold", op: "in", value: ONLINE },
    ];
    if (input.slug) and.push({ field: "slug", op: "eq", value: input.slug });
    if (input.item) and.push({ field: "id", op: "eq", value: input.item });
    if (input.category) and.push({ field: "category", op: "eq", value: input.category });
    const page = await ctx.ops.call<PublicPage>("public.list", {
      object: ITEM,
      filter: { and },
      sort: { field: "name", direction: "asc" },
      limit: input.limit,
      ...(input.cursor ? { cursor: input.cursor } : {}),
    });
    const items = await Promise.all(
      page.items.map(async (item) => {
        // An active variant of a published item, in the order staff made them (Small before
        // Large: record ids sort by when they were made, ADR 0015), and what each may tell a
        // buyer of its stock.
        const variants = await ctx.ops.call<PublicPage>("public.list", {
          object: VARIANT,
          filter: { field: "item", op: "eq", value: item.id },
          sort: { field: "id", direction: "asc" },
          limit: VARIANTS_PER_ITEM,
        });
        const stock = Object.fromEntries(
          await Promise.all(
            variants.items.map(async (variant) => {
              const shown = await ctx.ops.call<{
                status: StockShown["status"];
                available?: number;
              }>("stock.get", { object: VARIANT, id: variant.id });
              return [variant.id, shown] as const;
            }),
          ),
        );
        return toItemOnSale(item, variants.items, stock, variants.currency ?? null);
      }),
    );
    // An item with no variant on sale has nothing to buy: it is not shown.
    const onSale = items.filter((item) => item.variants.length > 0);
    const categories = [
      ...new Set(onSale.map((item) => item.category).filter((c): c is string => Boolean(c))),
    ];
    return { items: onSale, categories, nextCursor: page.nextCursor ?? null };
  },
});

const deliveryOnSale = z.object({
  id: z.string().describe("The option: order.quote and order.start take it as the delivery"),
  object: z.literal(DELIVERY),
  name: z.string().nullable(),
  kind: z.enum(["post", "collect"]),
  price: z.number().nullable().describe("Postage in the major unit of `currency`; 0 is free"),
  freeOver: z.number().nullable().describe("No postage when the goods come to at least this"),
  countries: z
    .array(z.string())
    .describe("Post only: the two-letter countries it posts to; empty with everywhereElse"),
  everywhereElse: z.boolean().describe("Post only: it posts everywhere no other option names"),
  collectAt: z.string().nullable().describe("Collect only: where the buyer picks it up"),
});

export const deliveryOptions = defineTool({
  description:
    "The ways an online order can reach its buyer, for a checkout's choice: each active post " +
    "option (its price, free over an amount, the countries it posts to) and each collect option " +
    "(where to collect). Take it now is for buying at the gym, not here. Prices are in the major " +
    "unit of `currency`, shown as set: order.quote prices the order with the option chosen, and " +
    "the host refuses an option that is off or does not post to the address. Read-only.",
  input: z.object({}),
  output: z.object({
    options: z.array(deliveryOnSale),
    currency: z.string().nullable(),
  }),
  risk: "read",
  audiences: ["customer", "public"],
  async handler(_input, ctx) {
    const page = await ctx.ops.call<PublicPage>("public.list", {
      object: DELIVERY,
      filter: {
        and: [
          { field: "kind", op: "in", value: ONLINE_DELIVERY },
          { field: "active", op: "eq", value: true },
        ],
      },
      sort: { field: "price", direction: "asc" },
      limit: 50,
    });
    return {
      currency: page.currency ?? null,
      options: page.items.map((option) => {
        const v = option.values;
        const listed = (text(v.countries) ?? "").split(/[\s,]+/).filter(Boolean);
        return {
          id: option.id,
          object: DELIVERY as typeof DELIVERY,
          name: text(v.name),
          kind: v.kind === "post" ? ("post" as const) : ("collect" as const),
          price: num(v.price),
          freeOver: num(v.freeOver),
          countries: listed.filter((c) => c !== "*").map((c) => c.toUpperCase()),
          everywhereElse: listed.includes("*"),
          collectAt: text(v.collectAt),
        };
      }),
    };
  },
});
