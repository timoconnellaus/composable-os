// The demo gym (packages/demo-data, core's demo job) loaded into a fresh client with the first
// client's twelve packs, through the real host and sandbox: as the admin who pressed Load, a part
// at a time until done; every place and tab of the gym's menu then has rows; a second load changes
// nothing; Clear removes exactly what it made; a live client refuses it.
import { env } from "cloudflare:workers";
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
  setDeployedProduct,
  setDeployedTestEnvironment,
} from "@composable-os/core";
import { type ClientDb, type ClientDbSnapshot, clientDatabase } from "@composable-os/db/client-db";
import {
  copyObjectName,
  fillCopy,
  fillCopyFromSnapshot,
  type SnapshotSource,
} from "@composable-os/db/client-draft";
import { clientDbHold } from "@composable-os/db/sql-export";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, db, host, install, source } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

/** The first client's packs, each as the release carries it. */
const FIRST_CLIENT = [
  "content",
  "bookings",
  "memberships",
  "programs",
  "courses",
  "ticketing",
  "shop",
  "forms",
  "rostering",
  "dailychecks",
  "equipment",
  "knowledge",
];
const PACKS = Object.fromEntries(FIRST_CLIENT.map((id) => [id, packFiles(id)]));

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !(s.id in PACKS)),
    ...FIRST_CLIENT.map((id) => ({ id, version: "0.1.0" })),
  ],
  commitShipped: (id) =>
    PACKS[id]
      ? host.commit({
          id,
          files: PACKS[id] as Record<string, string>,
          message: `Shipped ${id} 0.1.0`,
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

const integrations = integrationRuntime(env);
let admin: ActingUser;
const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: shippedHost,
});
const run = <T = Record<string, unknown>>(name: string, input: unknown) =>
  invokeByName(name, input, staff()) as Promise<T>;

interface Job {
  state: string;
  done: number;
  total: number;
  records: number;
  error: string | null;
}

async function loadAll(): Promise<Job> {
  for (let i = 0; i < 400; i++) {
    const job = await run<Job>("demo.step", { dataset: "gym" });
    if (job.error) throw new Error(`demo stopped at ${job.done}/${job.total}: ${job.error}`);
    if (job.state === "loaded") return job;
    if ((job as Job & { waiting?: boolean }).waiting)
      await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error("demo never finished");
}

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  for (const id of FIRST_CLIENT) await run("extension.install", { id, shipped: true });
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: "Australia/Sydney", baseCurrency: "AUD" }).catch(
    () => undefined,
  );
  setDeployedProduct({ COS_PRODUCT: "gym" });
  setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
}, 300_000);

afterAll(() => {
  setDeployedProduct(null);
  setDeployedTestEnvironment(null);
});

/** What a core page lists, by the operation it reads with. */
const CORE_LISTS: Record<string, [string, Record<string, unknown>, string]> = {
  people: ["person.list", { limit: 1 }, "items"],
  organisations: ["organisation.list", { limit: 1 }, "items"],
  tasks: ["task.list", { limit: 1 }, "items"],
  approvals: ["approval.list", {}, "items"],
  activity: ["activity.list", { limit: 1 }, "items"],
  inbox: ["inbox.list", {}, "items"],
  orders: ["order.list", { limit: 1 }, "items"],
  subscriptions: ["subscription.list", { limit: 1 }, "items"],
  dashboards: ["dashboard.list", {}, "items"],
  suggestedContacts: ["suggestedContact.list", {}, "groups"],
  duplicates: ["duplicate.list", { object: "person" }, "groups"],
};
/** What a pack screen shows, by the list of records behind it. */
const SCREEN_LISTS: Record<string, string> = {
  "bookings/timetable": "bookings.class",
  "bookings/classList": "bookings.class",
  "bookings/desk": "bookings.class",
  "shop/orders": "shop.shipment",
  "programs/bank": "programs.exercise",
  "programs/builder": "programs.program",
  "rostering/roster": "rostering.shift",
  "rostering/timeOff": "rostering.shift",
  "rostering/pay": "rostering.shift",
  "rostering/patterns": "rostering.dutyseries",
  "rostering/qualifications": "rostering.duty",
  "rostering/checklists": "rostering.duty",
  "rostering/myShifts": "rostering.shift",
  "rostering/offers": "rostering.shift",
  "rostering/myTimeOff": "rostering.shift",
  "rostering/myCalendar": "rostering.shift",
  "knowledge/readStatus": "knowledge.procedure",
  "knowledge/toRead": "knowledge.procedure",
  "knowledge/procedures": "knowledge.procedure",
};

/** Every place, tab and part of the admin's menu with nothing behind it. */
async function emptyParts(): Promise<string[]> {
  const mine = await run<{
    places: { key: string; tabs: { label: string; parts: { kind: string; ref: string }[] }[] }[];
  }>("places.mine", {});
  const empty: string[] = [];
  for (const place of mine.places) {
    for (const tab of place.tabs) {
      for (const part of tab.parts) {
        const at = `${place.key} / ${tab.label} / ${part.ref}`;
        let count: number | null = null;
        if (part.kind === "list") {
          const object = part.ref.split("@")[0] as string;
          count = (await run<{ items: unknown[] }>("record.list", { object, limit: 1 })).items
            .length;
        } else if (part.kind === "core" && CORE_LISTS[part.ref]) {
          const [op, input, field] = CORE_LISTS[part.ref] as [
            string,
            Record<string, unknown>,
            string,
          ];
          const out = await run<Record<string, unknown>>(op, input);
          count = Array.isArray(out[field]) ? (out[field] as unknown[]).length : 1;
        } else if (part.kind === "screen" && SCREEN_LISTS[part.ref]) {
          const object = SCREEN_LISTS[part.ref] as string;
          count = (await run<{ items: unknown[] }>("record.list", { object, limit: 1 })).items
            .length;
        }
        if (count === 0) empty.push(at);
      }
    }
  }
  return empty;
}

/**
 * The tabs the demo leaves empty, as its result says: what comes from email the business
 * receives, and Online's course plans (stage 86: a sold object's list in its slice; the demo
 * sells none). Its paid parts (memberships, orders, tickets, shipments, recurring payments) are
 * paid through the pretend provider, which this client gets when it has no payments connection.
 */
const EMPTY_BY_DESIGN = [
  "people / To review / suggestedContacts",
  // Online's course plans (stage 86: a sold object's list in its slice): the demo sells none.
  "courses / Course plans / courses.plan",
  "inbox / Inbox / inbox",
];

const count = async (sql: string) =>
  Number((await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0);

describe("the demo gym", () => {
  let loaded: Job;

  it("loads through the host's operations, a part at a time, with eight weeks of history", async () => {
    loaded = await loadAll();
    // The pretend provider's events arrive in their own time, as a real provider's do: the
    // memberships, shipments and tickets they make follow the load.
    await vi.waitFor(
      async () =>
        expect(
          await count("SELECT count(*) AS n FROM x_memberships_membership WHERE status = 'active'"),
        ).toBeGreaterThan(50),
      { timeout: 120_000, interval: 1_000 },
    );
    await vi.waitFor(
      async () =>
        expect(
          await count("SELECT count(*) AS n FROM core_subscription WHERE state = 'past_due'"),
        ).toBeGreaterThan(0),
      { timeout: 120_000, interval: 1_000 },
    );
    expect(loaded.done).toBe(loaded.total);
    expect(loaded.records).toBeGreaterThan(1000);
    // History happened on its days, through Bookings' own tools: attended, no-shows, a waitlist.
    expect(
      await count("SELECT count(*) AS n FROM x_bookings_booking WHERE state = 'attended'"),
    ).toBeGreaterThan(1000);
    expect(
      await count("SELECT count(*) AS n FROM x_bookings_booking WHERE state = 'no_show'"),
    ).toBeGreaterThan(20);
    expect(
      await count("SELECT count(*) AS n FROM x_bookings_booking WHERE state = 'waiting'"),
    ).toBeGreaterThan(0);
    const earliest = await env.DB.prepare(
      "SELECT min(created_at) AS at FROM x_bookings_booking",
    ).first<{ at: string }>();
    expect(Date.parse(earliest?.at ?? "") < Date.now() - 50 * 86_400_000).toBe(true);
    // Every audit row written at a carried clock keeps the real time beside it.
    const carried = await env.DB.prepare(
      "SELECT origin FROM core_audit WHERE origin LIKE '%\"carried\"%' LIMIT 1",
    ).first<{ origin: string }>();
    const origin = JSON.parse(carried?.origin ?? "{}") as {
      carried?: { at: string; realAt: string };
    };
    expect(Date.parse(origin.carried?.realAt ?? "") > Date.parse(origin.carried?.at ?? "")).toBe(
      true,
    );
  }, 1_800_000);

  it("leaves something in every place and tab of the gym's menu, but the inbox, paid parts included", async () => {
    expect((await emptyParts()).sort()).toEqual([...EMPTY_BY_DESIGN].sort());
    // Paid through the pretend provider: memberships granted by its events, a few failing.
    expect(
      await count("SELECT count(*) AS n FROM x_memberships_membership WHERE status = 'active'"),
    ).toBeGreaterThan(50);
    expect(
      await count("SELECT count(*) AS n FROM core_subscription WHERE state = 'past_due'"),
    ).toBeGreaterThan(0);
    expect(await count("SELECT count(*) AS n FROM x_ticketing_ticket")).toBeGreaterThan(0);
    expect(
      await count("SELECT count(*) AS n FROM x_shop_shipment WHERE state = 'to_pack'"),
    ).toBeGreaterThan(0);
    // Its result says what stays empty, and nothing about payments (none were skipped).
    const status = await run<{ datasets: { gaps: string[] }[] }>("demo.status", {});
    expect(status.datasets[0]?.gaps.join(" ")).toContain("Inbox");
    expect(status.datasets[0]?.gaps.join(" ")).not.toContain("Memberships");
  }, 300_000);

  // Stage 87 step 2 (ADR 1091): the builder's preview copy of the demo gym, and how long it holds
  // live writes. On D1 (the suite's default) the copy is unheld and the time is the export and
  // import's; with COS_TEST_DB=client-db it is a ClientDb copied under the live database's hold.
  it("is copied whole for the builder's preview, and says how long live was held", async () => {
    const bindings = env as unknown as {
      DB: D1Database;
      DRAFT_DB: D1Database;
      CLIENT_DB?: DurableObjectNamespace<ClientDb>;
    };
    // CLIENT_DB is bound only when the suite runs on a client's database (COS_TEST_DB=client-db),
    // whose `env.DB` is the client `test-client` (packages/db testing/use-client-db.ts).
    const ns = bindings.CLIENT_DB;
    const held = Boolean(ns);
    const TEST_CLIENT = "test-client";
    const copy = ns ? clientDatabase(ns, copyObjectName(TEST_CLIENT)) : bindings.DRAFT_DB;
    // Before: ADR 0614's export under live's hold (or unheld on D1). After, on a client's
    // database: the in-object snapshot cos-client-db takes first.
    const exported = await fillCopy(bindings.DB, copy, {
      hold: ns ? clientDbHold(ns, TEST_CLIENT) : "unheld",
    });
    const stub = ns?.get(ns.idFromName(TEST_CLIENT));
    const snapped = stub
      ? await fillCopyFromSnapshot(copy, {
          snapshot: () => stub.snapshot() as Promise<ClientDbSnapshot>,
          snapshotPart: (id, index) =>
            stub.snapshotPart(id, index) as ReturnType<SnapshotSource["snapshotPart"]>,
        })
      : null;
    const filled = snapped ?? exported;
    const bytes = ns
      ? await ns.get(ns.idFromName(TEST_CLIENT)).size()
      : ((await bindings.DB.prepare("SELECT 1").run()).meta.size_after ?? 0);
    console.log(
      `demo gym preview copy: ${held ? "ClientDb, held" : "D1, unheld"}; ${(bytes / 1_048_576).toFixed(1)} MB; ` +
        `${filled.parts} part(s); export: live held ${exported.heldMs} ms, fill ${exported.tookMs} ms` +
        (snapped ? `; snapshot: live waited ${snapped.heldMs} ms, fill ${snapped.tookMs} ms` : ""),
    );
    for (const table of ["core_person", "core_audit", "x_bookings_booking"]) {
      const live = await count(`SELECT count(*) AS n FROM ${table}`);
      const copied = await copy
        .prepare(`SELECT count(*) AS n FROM ${table}`)
        .first<{ n: number }>();
      expect(copied?.n, table).toBe(live);
    }
    if (held) expect(filled.heldMs).toBeGreaterThan(0);
    else expect(filled.heldMs).toBe(0);
  }, 600_000);

  it("changes nothing when loaded again", async () => {
    const people = await count("SELECT count(*) AS n FROM core_person WHERE deleted_at IS NULL");
    const again = await run<Job>("demo.step", { dataset: "gym" });
    expect(again).toMatchObject({ state: "loaded", records: loaded.records });
    expect(await count("SELECT count(*) AS n FROM core_person WHERE deleted_at IS NULL")).toBe(
      people,
    );
  });

  it("clears exactly what it made", async () => {
    const before = await run<{ id: string }>("person.create", {
      givenName: "Not",
      familyName: "Demo",
    });
    const paidOrders = await count("SELECT count(*) AS n FROM core_order WHERE state = 'paid'");
    expect(paidOrders).toBeGreaterThan(0);
    const kept = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const job = await run<{ state: string; waiting: boolean; failed: string[]; kept: string[] }>(
        "demo.clear",
        { dataset: "gym" },
      );
      expect(job.failed).toEqual([]);
      for (const k of job.kept) kept.add(k);
      if (job.state === "none") break;
      if (job.waiting) await new Promise((r) => setTimeout(r, 1_000));
    }
    // Paid orders stay in the books, and Clear says so; the subscriptions it started are ended,
    // and the pretend provider's connection it made is gone.
    expect([...kept].join(" ")).toContain("Orders paid through the pretend provider stay");
    expect([...kept].join(" ")).toContain("An event whose tickets were sold stays");
    // A subscription set to end with its period charges nothing more, and Clear says so.
    expect(await count("SELECT count(*) AS n FROM core_order WHERE state = 'paid'")).toBe(
      paidOrders,
    );
    // Ending one goes through the provider, whose event arrives in its own time.
    await vi.waitFor(
      async () =>
        expect(
          await count(
            "SELECT count(*) AS n FROM core_subscription WHERE state IN ('active', 'trialing', 'past_due') AND cancel_at_period_end = 0",
          ),
        ).toBe(0),
      { timeout: 120_000, interval: 1_000 },
    );
    expect(
      await count(
        "SELECT count(*) AS n FROM core_integration_connection WHERE vendor = 'payments' AND status = 'active'",
      ),
    ).toBe(0);
    expect(await count("SELECT count(*) AS n FROM core_demo_records")).toBe(0);
    expect(
      await count(
        "SELECT count(*) AS n FROM core_person WHERE deleted_at IS NULL AND id != '" +
          before.id +
          "' AND display_name != 'admin user'",
      ),
    ).toBe(0);
    expect(
      await count("SELECT count(*) AS n FROM x_bookings_booking WHERE deleted_at IS NULL"),
    ).toBe(0);
    // What it did not make is still there.
    expect(await count(`SELECT count(*) AS n FROM core_person WHERE id = '${before.id}'`)).toBe(1);
  }, 1_800_000);

  it("is refused on a live client", async () => {
    setDeployedTestEnvironment(null);
    try {
      await expect(run("demo.step", { dataset: "gym" })).rejects.toMatchObject({
        code: "forbidden",
      });
      const status = await run<{ refused: string | null }>("demo.status", {});
      expect(status.refused).toBe("live");
    } finally {
      setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
    }
  });
});

// ADR 1060's limits that live in the runner: a tool's code cannot set or forward a carried clock,
// whatever its input or its calls carry; only the host's own caller marks give a run one.
describe("a carried clock from extension code", () => {
  it("is never set by a tool's input or its calls", async () => {
    await install(
      admin,
      "stampers",
      source(
        "stampers",
        `label: "Stampers (fixture)",
  objects: { note: { role: "setup", label: "Note", plural: "Notes", titleField: "name", fields: { name: { type: "text", label: "Name" } } } },
  permissions: { write: ["stampers.note"], modules: ["ops"] },
  tools: {
    stamp: defineTool({
      description: "Test fixture: makes a note, trying to carry a clock in its call.",
      input: z.object({ carriedAt: z.string().optional() }),
      output: z.object({ id: z.string() }),
      risk: "write",
      handler: (input, ctx) =>
        ctx.ops.call("record.create", { object: "stampers.note", values: { name: "stamped" }, carriedAt: input.carriedAt, clock: input.carriedAt }),
    }),
  },`,
      ),
    );
    await refreshSchemaRegistry(db.query);
    const out = await run<{ id: string }>("x.stampers.stamp", {
      carriedAt: "2026-01-05T09:00:00.000Z",
    });
    const row = await env.DB.prepare("SELECT created_at FROM x_stampers_note WHERE id = ?")
      .bind(out.id)
      .first<{ created_at: string }>();
    expect(Date.now() - Date.parse(row?.created_at ?? "")).toBeLessThan(60_000);
    const audit = await env.DB.prepare(
      "SELECT origin FROM core_audit WHERE operation = 'record.create' ORDER BY rowid DESC LIMIT 1",
    ).first<{ origin: string }>();
    expect(audit?.origin).not.toContain("carried");
  });
});
