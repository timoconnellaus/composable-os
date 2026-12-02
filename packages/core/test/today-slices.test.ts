// Stage 86 step 1 (ADR 1080, Part D): `today.get` by slice, under the gym product. Each item names
// its slice (a pack's from the slice holding its pack, the host's from the product's `today`,
// else across); each slice says how much waits: its home queue's waiting records the caller may
// list, else its items needing attention. A caller who may not list the queue gets no count from
// it. The host's Today items are the ones the product check knows.
import { env } from "cloudflare:workers";
import { HOST_TODAY_ITEMS } from "@composable-os/products";
import { defineExtension, defineTool, toManifest, z } from "@composable-os/sdk";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedRecordId } from "../src/extensions/seed.ts";
import { getObject } from "../src/fields/index.ts";
import {
  type ActingUser,
  invokeByName,
  memoryWidgetCache,
  PRODUCT_VAR,
  setDeployedProduct,
} from "../src/index.ts";
import { HOST_ITEMS } from "../src/today/host.ts";
import { waitingWhere } from "../src/today/slices.ts";
import { reconcile } from "./extension-helpers.ts";
import { context, createUser, db } from "./helpers.ts";
import { releasePackExtensions } from "./release-packs.ts";

type Answer = {
  items: { key: string; slice: string | null; state: string; value: number }[];
  slices: { key: string; waiting: number }[];
};

const tool = (permission?: string) =>
  defineTool({
    description: "Fixture: a read.",
    input: z.object({}),
    output: z.object({}),
    risk: "read",
    ...(permission ? { permission } : {}),
    handler: () => ({}),
  });

/** A shipped Shop of the fixture's own: shipments with a queue, and an item counting them. */
const SHOP = toManifest(
  defineExtension({
    id: "shop",
    version: "1.0.0",
    contractVersion: 1,
    label: "Fixture shop",
    objects: {
      shipment: {
        role: "work",
        label: "Shipment",
        plural: "Shipments",
        titleField: "name",
        fields: {
          name: { type: "text", label: "Name" },
          state: {
            type: "select",
            label: "State",
            options: [
              { value: "to_pack", label: "To pack" },
              { value: "packed", label: "Packed" },
              { value: "sent", label: "Sent" },
            ],
          },
        },
        states: {
          field: "state",
          initial: "to_pack",
          moves: [
            { from: "to_pack", to: "packed", by: ["staff"] },
            { from: ["to_pack", "packed"], to: "sent", by: ["staff"], final: true },
          ],
        },
        queue: { waiting: ["to_pack", "packed"] },
        place: { key: "shop" },
      },
    },
    tools: { desk: tool("shop:desk") },
    roles: {
      clerk: {
        label: "Clerk",
        description: "Fixture: reads nothing.",
        permissions: [],
        read: [],
      },
    },
    todayItems: {
      toSend: {
        label: "To send",
        format: "count",
        sql: "SELECT count(*) AS value FROM rec_x_shop_shipment s WHERE s.state IN ('to_pack', 'packed')",
        attention: { above: 0 },
        opens: ["desk"],
      },
    },
  } as never),
);

/** A shipped Ticketing of the fixture's own: an item needing attention, and no queue. */
const TICKETING = toManifest(
  defineExtension({
    id: "ticketing",
    version: "1.0.0",
    contractVersion: 1,
    label: "Fixture ticketing",
    objects: {},
    tools: { look: tool() },
    todayItems: {
      unsold: {
        label: "Unsold",
        format: "count",
        sql: "SELECT 3 AS value",
        attention: { above: 0 },
        opens: ["look"],
      },
    },
  } as never),
);

async function install(m: { id: string; version: string }) {
  const now = new Date().toISOString();
  await env.DB.prepare("DELETE FROM core_extensions WHERE id = ?").bind(m.id).run();
  await env.DB.prepare(
    `INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at)
     VALUES (?, 'shipped', 'active', ?, 'test', ?, ?, ?, ?)`,
  )
    .bind(m.id, m.version, JSON.stringify(m), admin.id, now, now)
    .run();
}

let admin: ActingUser;
const today = (user: ActingUser) =>
  invokeByName(
    "today.get",
    {},
    context(user, { widgetCache: memoryWidgetCache() }),
  ) as Promise<Answer>;

beforeAll(async () => {
  admin = await createUser("admin");
  await env.DB.prepare("DELETE FROM core_extensions").run();
  await reconcile(SHOP);
  await install(SHOP);
  await install(TICKETING);
  setDeployedProduct({ [PRODUCT_VAR]: "gym" });
  for (const name of ["one", "two", "three"]) {
    await invokeByName(
      "record.create",
      { object: "shop.shipment", values: { name } },
      context(admin),
    );
  }
  // One sent: done, not waiting.
  await env.DB.prepare(
    "UPDATE x_shop_shipment SET state = 'sent' WHERE id = (SELECT id FROM x_shop_shipment LIMIT 1)",
  ).run();
});
afterAll(() => setDeployedProduct(null));

describe("today.get by slice", () => {
  it("names each item's slice and counts what waits in each, in the product's order", async () => {
    const answer = await today(admin);
    const slice = (key: string) => answer.items.find((i) => i.key === key)?.slice;
    expect(slice("shop.toSend")).toBe("shop");
    expect(slice("ticketing.unsold")).toBe("events");
    // The host's own items are across the business unless the product places them.
    expect(
      answer.items.filter((i) => i.key.startsWith("host.")).every((i) => i.slice !== "shop"),
    ).toBe(true);
    expect(answer.slices.map((s) => s.key)).toEqual([
      "gym",
      "events",
      "shop",
      "online",
      "memberships",
      "team",
      "website",
    ]);
    const waiting = Object.fromEntries(answer.slices.map((s) => [s.key, s.waiting]));
    // Shop: its home queue's two shipments waiting (to pack); the sent one is done.
    expect(waiting.shop).toBe(2);
    // Events has no queue: its items needing attention.
    expect(waiting.events).toBe(3);
    // Gym's queue (equipment faults) is not installed, and no item of Gym needs attention.
    expect(waiting.gym).toBe(0);
  });

  it("counts a queue only for a caller who may list it", async () => {
    const clerk = await createUser("viewer");
    await env.DB.prepare("UPDATE core_user SET pack_role = 'shop.clerk' WHERE id = ?")
      .bind(clerk.id)
      .run();
    const answer = await today(clerk);
    const waiting = Object.fromEntries(answer.slices.map((s) => [s.key, s.waiting]));
    // The clerk may not list shipments, and does not see the item that counts them.
    expect(answer.items.map((i) => i.key)).not.toContain("shop.toSend");
    expect(waiting.shop).toBe(0);
  });

  it("puts every item across the business with no product", async () => {
    setDeployedProduct({ [PRODUCT_VAR]: "salon" });
    try {
      const answer = await today(admin);
      expect(answer.items.every((i) => i.slice === null)).toBe(true);
      expect(answer.slices).toEqual([]);
    } finally {
      setDeployedProduct({ [PRODUCT_VAR]: "gym" });
    }
  });
});

describe("the host's Today items", () => {
  it("are the ones a product may name (products' HOST_TODAY_ITEMS)", () => {
    expect([...HOST_TODAY_ITEMS].sort()).toEqual(HOST_ITEMS.map((i) => i.key).sort());
  });
});

describe("a queue's waiting records, as record.list filters them", () => {
  const pack = (id: string) => {
    const found = releasePackExtensions.map((e) => toManifest(e)).find((m) => m.id === id);
    if (!found) throw new Error(`no pack ${id}`);
    return found;
  };
  const LEADS = pack("leads");
  const DEALS = pack("deals");

  /** How many records `waitingWhere` counts for `ref` (null: it reads no field). */
  async function counted(m: typeof LEADS, ref: string, spec = m.objects[ref.split(".")[1] ?? ""]) {
    const object = getObject(ref);
    if (!object || !spec) throw new Error(`no ${ref}`);
    const where = waitingWhere(m.id, spec, object, object.source, (o) => sql.table(o.source));
    if (!where) return null;
    const result = await sql<{ n: number }>`
      SELECT count(*) AS n FROM ${sql.table(object.source)} WHERE ${where}
    `.execute(db.query);
    return Number(result.rows[0]?.n);
  }
  /** How many `record.list` lists with `filter` (its own reading of the same field). */
  async function listed(object: string, filter: unknown) {
    const answer = (await invokeByName(
      "record.list",
      { object, filter, limit: 100 },
      context(admin),
    )) as { items: unknown[] };
    return answer.items.length;
  }

  beforeAll(async () => {
    for (const m of [DEALS, LEADS]) {
      await reconcile(m);
      await install(m);
    }
  });

  it("counts a lead by its status field (`queue.field`), with no states", async () => {
    const org = (await invokeByName(
      "organisation.create",
      { name: "Queue Co" },
      context(admin),
    )) as { id: string };
    for (const status of ["new", "new", "contacted", "qualified"]) {
      await invokeByName(
        "record.create",
        { object: "leads.lead", values: { name: `Lead ${status}`, organisation: org.id, status } },
        context(admin),
      );
    }
    const n = await counted(LEADS, "leads.lead");
    expect(n).toBe(await listed("leads.lead", { field: "status", op: "in", value: ["new"] }));
    expect(n).toBeGreaterThanOrEqual(2);
  });

  it("counts a deal by its stage's type (`open`) and by its stages' keys", async () => {
    const stage = (key: string) => seedRecordId("deals", "stage", key);
    const pipeline = seedRecordId("deals", "pipeline", "newBusiness");
    for (const [name, at] of [
      ["Open one", "nbLead"],
      ["Open two", "nbProposal"],
      ["Won one", "nbWon"],
    ] as const) {
      await invokeByName(
        "record.create",
        {
          object: "deals.deal",
          values: { name, pipeline, stage: stage(at), value: 100, expectedClose: "2031-01-01" },
        },
        context(admin),
      );
    }
    const open = await listed("deals.deal", { field: "status", op: "in", value: ["open"] });
    expect(open).toBe(2);
    // The deal's queue waits on `open`: its status, which the host keeps as its stage's type.
    expect(await counted(DEALS, "deals.deal")).toBe(open);
    // A queue naming stages by their keys counts the deals at those stages.
    const deal = DEALS.objects.deal;
    if (!deal) throw new Error("no deal");
    const byKeys = { ...deal, queue: { waiting: ["nbProposal", "nbWon"] } };
    expect(await counted(DEALS, "deals.deal", byKeys)).toBe(
      await listed("deals.deal", {
        field: "stage",
        op: "in",
        value: [stage("nbProposal"), stage("nbWon")],
      }),
    );
    // With no status field kept, the stage's type is read from the stage itself.
    const noStatus = { ...deal, stages: { ...deal.stages, status: undefined } } as typeof deal;
    expect(await counted(DEALS, "deals.deal", noStatus)).toBe(open);
    // Both at once: an open deal, or one at a named stage.
    const both = { ...deal, queue: { waiting: ["open", "nbWon"] } };
    expect(await counted(DEALS, "deals.deal", both)).toBe(3);
  });

  it("counts an object with states by its state field, as before", async () => {
    expect(await counted(SHOP, "shop.shipment")).toBe(2);
  });
});
