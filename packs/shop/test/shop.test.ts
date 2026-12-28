// Stage 37 step 5: the Shop pack against @composable-os/sdk/testing's in-memory host. Its
// manifest passes the contract checks with the goods, stock and delivery declarations the host
// enforces; what is opened to the public and to buyers is exactly the spec's; the tools only read
// and move shipments from a current read. apps/runner/test/shop.test.ts runs the same pack in the
// real host, with orders paid through the fake provider.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { shopDashboards } from "../dashboards.ts";
import extension from "../index.ts";

const SHIPMENT = "shop.shipment";

type Rows = Record<string, ({ id: string } & Record<string, unknown>)[]>;

function hostWith(
  records: Rows = {},
  sql: (input: Record<string, unknown>) => unknown = () => ({ rows: [] }),
) {
  const calls: Record<string, unknown>[] = [];
  const host = createTestHost(extension, {
    records,
    operations: {
      "query.sql": (input) => {
        calls.push(input);
        return sql(input);
      },
      "person.get": (input) => ({ id: input.id, displayName: "Alice Buyer" }),
    },
  });
  return { host, calls };
}

describe("the Shop pack (test host)", () => {
  it("passes the contract checks, with goods, stock and delivery declared for the host", () => {
    const { host } = hostWith();
    expect(host.issues).toEqual([]);
    const { item, variant, delivery, shipment } = host.manifest.objects;
    // Sold where its item says, counted on a shelf, low stock told to shop:stock's holders.
    expect(variant?.sellable).toMatchObject({
      price: "price",
      goods: { soldIn: "item.whereSold" },
    });
    // Nobody counts a new one until somebody starts (ADR 2451).
    expect(variant?.stock).toEqual({
      startsOff: true,
      reorderAt: "reorderAt",
      reorderQty: "reorderQty",
      notify: "shop:stock",
    });
    expect(item?.fields.whereSold).toMatchObject({ required: true, default: "both" });
    expect(delivery?.sellable?.delivery).toEqual({
      kind: "kind",
      freeOver: "freeOver",
      countries: "countries",
      active: "active",
    });
    expect(delivery?.sellable?.grants?.object).toBe("shipment");
    // Prices, postage and where an option posts are a person's to change.
    for (const [object, field] of [
      [variant, "price"],
      [delivery, "price"],
      [delivery, "freeOver"],
      [delivery, "countries"],
      [delivery, "active"],
    ] as const) {
      expect(object?.fields[field]?.personApproves, field).toBe(true);
    }
    // The buyer's field is not required: erasing them clears it and the shipment stays.
    expect(shipment?.fields.buyer?.required).toBeFalsy();
    expect(shipment?.states?.moves.filter((m) => m.to === "void")).toEqual([
      { from: ["to_pack", "packed", "ready"], to: "void", by: ["host"], final: true },
    ]);
  });

  it("opens to outsiders only what a shop page shows, and a buyer's own shipments", () => {
    const { host } = hostWith();
    const { item, variant, delivery, shipment } = host.manifest.objects;
    expect(item?.public?.read).toEqual([
      "name",
      "slug",
      "description",
      "image",
      "image2",
      "image3",
      "category",
      "whereSold",
      "option1Name",
      "option2Name",
      "option3Name",
      "publishedAt",
    ]);
    // An active variant of a published item; never its cost, supplier, codes or reorder level.
    expect(variant?.public).toEqual({
      read: ["item", "name", "option1", "option2", "option3", "price", "maxPerOrder"],
      when: [{ field: "state", in: ["active"] }, { via: "item" }],
    });
    for (const hidden of ["costPrice", "supplier", "sku", "barcode", "reorderAt", "reorderQty"]) {
      expect(variant?.public?.read).not.toContain(hidden);
    }
    expect(delivery?.public?.read).toEqual([
      "name",
      "kind",
      "price",
      "freeOver",
      "countries",
      "collectAt",
      "active",
    ]);
    expect(shipment?.customer).toMatchObject({ field: "buyer", write: [] });
    // Every tool is the staff's but a shop page's two reads (stage 84 step 1, ADR 1042), read only,
    // and a signed-in customer's own (stage 185): what they hire, and being told it is back.
    const open = ["itemsOnSale", "deliveryOptions"];
    const own = {
      myHires: "read",
      takeOne: "write",
      giveUp: "write",
      tellMe: "write",
      wantedMine: "read",
    };
    for (const [name, tool] of Object.entries(host.manifest.tools)) {
      if (open.includes(name)) {
        expect(tool.audiences, name).toEqual(["customer", "public"]);
        expect(tool.risk, name).toBe("read");
      } else if (name in own) {
        expect(tool.audiences, name).toEqual(["customer"]);
        expect(tool.risk, name).toBe(own[name as keyof typeof own]);
      } else expect(tool.audiences ?? ["staff"], name).toEqual(["staff"]);
    }
  });

  it("seeds collect and take it now at no charge, and two post options off until priced", () => {
    const { host } = hostWith();
    const seed = host.manifest.objects.delivery?.seed ?? {};
    expect(seed.collect).toMatchObject({ kind: "collect", price: 0, active: true });
    expect(seed.here).toMatchObject({ kind: "here", price: 0, active: true });
    expect(seed.post).toMatchObject({ kind: "post", active: false });
    expect(seed.post?.price).toBeUndefined();
    expect(seed.international).toMatchObject({ kind: "post", countries: "*", active: false });
    // New post options take the business's country from the setting.
    expect(host.manifest.objects.delivery?.fields.countries?.defaultSetting).toBe("country");
    expect(host.manifest.settings.country?.type).toBe("text");
  });

  it("gives the stockroom role stock and the catalogue, and lets a desk be granted the rest", () => {
    const { host } = hostWith();
    expect(host.manifest.roles).toEqual({
      stockroom: {
        label: "Stockroom",
        description: expect.any(String),
        permissions: ["shop:stock"],
        read: ["shop.item", "shop.variant"],
      },
    });
    expect(host.manifest.grantable).toEqual([
      "shop:read",
      "shop:fulfil",
      "shop:lend",
      "shop:hireSetup",
    ]);
  });

  it("stockLevels reads the host's numbers, lowest first, and narrows by low, category and supplier", async () => {
    const { host, calls } = hostWith({}, () => ({
      rows: [
        {
          variant_id: "v1",
          variant: "Club hoodie, L",
          item_id: "i1",
          item: "Club hoodie",
          category: "Clothing",
          on_hand: 2,
          held: 1,
          available: 1,
          reorder_at: 3,
          reorder_qty: 12,
          supplier_id: "org_1",
          supplier: "Hoodies Co",
        },
        {
          variant_id: "v2",
          variant: "Water",
          item_id: "i2",
          item: "Water",
          category: "Drinks",
          on_hand: 30,
          held: 0,
          available: 30,
          reorder_at: null,
          reorder_qty: null,
          supplier_id: null,
          supplier: null,
        },
      ],
    }));
    const out = (await host.runTool("stockLevels", {})) as {
      truncated: boolean;
      variants: { variantId: string; low: boolean }[];
    };
    expect(out.truncated).toBe(false);
    expect(
      out.variants.map((v: { variantId: string; low: boolean }) => [v.variantId, v.low]),
    ).toEqual([
      ["v1", true],
      ["v2", false],
    ]);
    await host.runTool("stockLevels", { lowOnly: true, category: "Clothing", supplierId: "org_1" });
    const last = calls.at(-1) as { sql: string; params: unknown[] };
    expect(last.sql).toContain("v._stk_on_hand <= v.reorder_at");
    expect(last.params).toEqual(["Clothing", "org_1"]);
    // Only the rec_* views: no table, no write.
    expect(last.sql).not.toMatch(/\bcore_/);
  });

  // The host's query.sql as the real one behaves: at most maxRows rows (200 when none is given),
  // with truncated set when there were more.
  function stockHost(count: number, reply: (rows: unknown[], maxRows: number) => unknown) {
    const all = Array.from({ length: count }, (_, i) => ({
      variant_id: `v${i}`,
      variant: `Variant ${i}`,
      item_id: "i1",
      item: "Club hoodie",
      category: "Clothing",
      on_hand: 1,
      held: 0,
      available: 1,
      reorder_at: 3,
      reorder_qty: 12,
      supplier_id: null,
      supplier: null,
    }));
    return hostWith({}, (input) => {
      const maxRows = typeof input.maxRows === "number" ? input.maxRows : 200;
      return reply(all.slice(0, maxRows), maxRows);
    });
  }
  type Levels = { truncated: boolean; variants: unknown[] };

  it("stockLevels asks the host for 200 rows and says truncated when the host does", async () => {
    const { host, calls } = stockHost(201, (rows, maxRows) => ({
      rows,
      truncated: 201 > maxRows,
    }));
    const out = (await host.runTool("stockLevels", {})) as Levels;
    const call = calls.at(-1) as { sql: string; maxRows?: number };
    expect(call.maxRows).toBe(200);
    // The host does the limiting; the statement carries no LIMIT of its own.
    expect(call.sql).not.toMatch(/\bLIMIT\b/i);
    // Low first, then the least available, then by name.
    expect(call.sql).toContain(
      "ORDER BY (v.reorder_at IS NOT NULL AND v._stk_on_hand <= v.reorder_at) DESC, " +
        "v._stk_available ASC, v.name ASC",
    );
    expect(out.variants).toHaveLength(200);
    expect(out.truncated).toBe(true);
  });

  it("stockLevels says not truncated at exactly 200, or when the host says nothing", async () => {
    const exact = stockHost(200, (rows) => ({ rows, truncated: false }));
    const all = (await exact.host.runTool("stockLevels", {})) as Levels;
    expect(all.variants).toHaveLength(200);
    expect(all.truncated).toBe(false);
    // A reply without truncated, or with anything but true, is not truncated.
    for (const truncated of [undefined, "true", 1]) {
      const { host } = stockHost(200, (rows) => ({ rows, truncated }));
      expect(((await host.runTool("stockLevels", {})) as Levels).truncated).toBe(false);
    }
  });

  it("stockLevels reports truncation the same way for a filtered set", async () => {
    const { host, calls } = stockHost(250, (rows, maxRows) => ({
      rows,
      truncated: 250 > maxRows,
    }));
    const out = (await host.runTool("stockLevels", {
      lowOnly: true,
      category: "Clothing",
      supplierId: "org_1",
    })) as Levels;
    expect((calls.at(-1) as { maxRows?: number }).maxRows).toBe(200);
    expect(out.variants).toHaveLength(200);
    expect(out.truncated).toBe(true);
  });

  it("shipmentsToSend lists what is left to do, with the buyer's name", async () => {
    const { host } = hostWith({
      [SHIPMENT]: [
        { id: "s1", name: "Standard post", state: "to_pack", kind: "post", buyer: "p1" },
        { id: "s2", name: "Collect", state: "ready", kind: "collect", collectAt: "Desk" },
        { id: "s3", name: "Gone", state: "sent", kind: "post" },
      ],
    });
    type Listed = { shipments: { id: string; buyer: string | null }[] };
    const out = (await host.runTool("shipmentsToSend", {})) as Listed;
    expect(out.shipments.map((s: { id: string }) => s.id).sort()).toEqual(["s1", "s2"]);
    expect(out.shipments.find((s: { id: string }) => s.id === "s1")?.buyer).toBe("Alice Buyer");
    const ready = (await host.runTool("shipmentsToSend", { state: "ready" })) as Listed;
    expect(ready.shipments.map((s: { id: string }) => s.id)).toEqual(["s2"]);
  });

  it("markPacked and markSent move a shipment from where it is, with the tracking reference", async () => {
    const { host } = hostWith({
      [SHIPMENT]: [{ id: "s1", name: "Standard post", state: "to_pack", kind: "post" }],
    });
    const packed = await host.runTool("markPacked", { shipmentId: "s1" });
    expect(packed).toMatchObject({ moved: true, shipment: { state: "packed" } });
    const again = await host.runTool("markPacked", { shipmentId: "s1" });
    expect(again).toMatchObject({ moved: false, message: "Already packed." });
    const sent = await host.runTool("markSent", { shipmentId: "s1", tracking: "AB123" });
    expect(sent).toMatchObject({ moved: true, shipment: { state: "sent", tracking: "AB123" } });
    const update = host.calls.filter((c) => c.operation === "record.update").at(-1);
    expect(update?.input).toMatchObject({ object: SHIPMENT, id: "s1", from: "packed" });
  });

  it("markReady and markCollected hand a collect order over", async () => {
    const { host } = hostWith({
      [SHIPMENT]: [{ id: "s2", name: "Collect", state: "to_pack", kind: "collect" }],
    });
    expect(await host.runTool("markReady", { shipmentId: "s2" })).toMatchObject({
      moved: true,
      shipment: { state: "ready" },
    });
    expect(await host.runTool("markCollected", { shipmentId: "s2" })).toMatchObject({
      moved: true,
      shipment: { state: "collected" },
    });
  });

  it("counts sales as what buyers paid for the goods, after a code or a member's price", () => {
    const sales = shopDashboards.shopOverview.widgets.find((w) => w.id === "sales");
    const sql = (sales as { sql?: string }).sql ?? "";
    // A line keeps its price in line_total and its share of the order's discounts beside it
    // (ADR 0690): what it sold for is line_net.
    expect(sql).toContain("sum(l.line_net)");
    expect(sql).not.toContain("line_total");
  });

  it("declares a dashboard over the rec_* views only", () => {
    for (const widget of shopDashboards.shopOverview.widgets) {
      const sql = (widget as { sql?: string }).sql ?? "";
      expect(sql, widget.id).not.toMatch(/\bcore_\w+/);
    }
  });
});

// Stage 84 step 1: a shop page's two reads, against a host that answers public.list and
// stock.get as the seam would. apps/runner/test/shop.test.ts calls them as the public in the real
// host, where the seam itself leaves out drafts, retired variants and the rest.
describe("what a shop page reads (test host)", () => {
  function publicHost(stock: Record<string, { status: string; available?: number }> = {}) {
    const asked: { name: string; input: Record<string, unknown> }[] = [];
    const host = createTestHost(extension, {
      operations: {
        "public.list": (input) => {
          asked.push({ name: "public.list", input });
          if (input.object === "shop.item") {
            return {
              items: [
                {
                  id: "rec_hoodie",
                  values: {
                    name: "Club hoodie",
                    slug: "club-hoodie",
                    category: "Clothing",
                    whereSold: "both",
                    option1Name: "Size",
                    option2Name: "Colour",
                    image: { media: "med_front", alt: "The hoodie" },
                    image2: null,
                    image3: { media: "med_back", alt: "" },
                  },
                },
                { id: "rec_empty", values: { name: "Nothing left", whereSold: "online" } },
              ],
              nextCursor: null,
            };
          }
          if (input.object === "shop.variant") {
            const item = (input.filter as { value: string }).value;
            if (item !== "rec_hoodie") return { items: [], nextCursor: null, currency: "AUD" };
            const v = (id: string, option1: string, option2: string, price: number) => ({
              id,
              values: {
                item,
                name: `Club hoodie, ${option1} / ${option2}`,
                option1,
                option2,
                price,
              },
            });
            return {
              items: [
                v("rec_s_black", "S", "Black", 60),
                v("rec_m_black", "M", "Black", 60),
                v("rec_m_grey", "M", "Grey", 65),
              ],
              nextCursor: null,
              currency: "AUD",
            };
          }
          return {
            items: [
              {
                id: "rec_collect",
                values: {
                  name: "Collect at the gym",
                  kind: "collect",
                  price: 0,
                  collectAt: "Desk",
                },
              },
              {
                id: "rec_post",
                values: {
                  name: "Post",
                  kind: "post",
                  price: 10,
                  freeOver: 100,
                  countries: "AU nz",
                },
              },
              {
                id: "rec_world",
                values: { name: "International", kind: "post", price: 30, countries: "*" },
              },
              // Turned on before its postage was set: the host refuses it on every order.
              {
                id: "rec_unpriced",
                values: { name: "Express", kind: "post", price: null, countries: "AU" },
              },
            ],
            nextCursor: null,
            currency: "AUD",
          };
        },
        "stock.get": (input) => {
          asked.push({ name: "stock.get", input });
          return {
            object: "shop.variant",
            id: input.id,
            ...(stock[String(input.id)] ?? { status: "in_stock" }),
          };
        },
      },
    });
    return { host, asked };
  }

  it("itemsOnSale asks only for items sold online, and lays each out with its options and stock", async () => {
    const { host, asked } = publicHost({ rec_s_black: { status: "sold_out" } });
    const out = (await host.runTool("itemsOnSale", { slug: "club-hoodie" })) as {
      items: {
        id: string;
        options: { name: string; values: string[] }[];
        variants: { id: string; values: (string | null)[]; stock: { status: string } }[];
        pictures: { media: string }[];
        priceFrom: number | null;
        priceTo: number | null;
        currency: string | null;
      }[];
      categories: string[];
    };
    const items = asked.find((a) => a.input.object === "shop.item")?.input;
    expect(items?.filter).toEqual({
      and: [
        { field: "whereSold", op: "in", value: ["online", "both"] },
        { field: "slug", op: "eq", value: "club-hoodie" },
      ],
    });
    // Variants in the order they were made (ids sort by when).
    expect(asked.find((a) => a.input.object === "shop.variant")?.input.sort).toEqual({
      field: "id",
      direction: "asc",
    });
    // An item with no variant on sale is left out.
    expect(out.items.map((i) => i.id)).toEqual(["rec_hoodie"]);
    const [hoodie] = out.items;
    expect(hoodie?.options).toEqual([
      { name: "Size", values: ["S", "M"] },
      { name: "Colour", values: ["Black", "Grey"] },
    ]);
    expect(hoodie?.variants.map((v) => [v.id, v.values, v.stock.status])).toEqual([
      ["rec_s_black", ["S", "Black"], "sold_out"],
      ["rec_m_black", ["M", "Black"], "in_stock"],
      ["rec_m_grey", ["M", "Grey"], "in_stock"],
    ]);
    expect(hoodie?.pictures.map((p) => p.media)).toEqual(["med_front", "med_back"]);
    expect([hoodie?.priceFrom, hoodie?.priceTo, hoodie?.currency]).toEqual([60, 65, "AUD"]);
    expect(out.categories).toEqual(["Clothing"]);
  });

  it("deliveryOptions offers the active post and collect options, with the countries each posts to", async () => {
    const { host, asked } = publicHost();
    const out = (await host.runTool("deliveryOptions", {})) as {
      options: { id: string; kind: string; countries: string[]; everywhereElse: boolean }[];
    };
    expect(asked[0]?.input.filter).toEqual({
      and: [
        { field: "kind", op: "in", value: ["post", "collect"] },
        { field: "active", op: "eq", value: true },
      ],
    });
    expect(out.options.map((o) => [o.id, o.kind, o.countries, o.everywhereElse])).toEqual([
      ["rec_collect", "collect", [], false],
      ["rec_post", "post", ["AU", "NZ"], false],
      ["rec_world", "post", [], true],
    ]);
  });

  it("deliveryOptions leaves out an option with no price yet: the host sells none", async () => {
    const { host } = publicHost();
    const out = (await host.runTool("deliveryOptions", {})) as { options: { id: string }[] };
    expect(out.options.map((o) => o.id)).not.toContain("rec_unpriced");
  });
});
