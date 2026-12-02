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
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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

/** The tabs the demo leaves empty, as its result says (the paid parts and the inbox). */
const EMPTY_BY_DESIGN = [
  "people / To review / suggestedContacts",
  // Online's course plans (stage 86: a sold object's list in its slice): the demo sells none.
  "courses / Course plans / courses.plan",
  "inbox / Inbox / inbox",
  "payments / Orders / orders",
  "payments / Recurring payments / subscriptions",
];

const count = async (sql: string) =>
  Number((await env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0);

describe("the demo gym", () => {
  let loaded: Job;

  it("loads through the host's operations, a part at a time, with eight weeks of history", async () => {
    loaded = await loadAll();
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

  it("leaves something in every place and tab of the gym's menu, but the paid parts and the inbox", async () => {
    expect((await emptyParts()).sort()).toEqual([...EMPTY_BY_DESIGN].sort());
    const status = await run<{ datasets: { gaps: string[] }[] }>("demo.status", {});
    expect(status.datasets[0]?.gaps.join(" ")).toContain("Memberships");
  }, 300_000);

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
    for (let i = 0; i < 200; i++) {
      const job = await run<{ state: string; failed: string[] }>("demo.clear", { dataset: "gym" });
      if (job.failed.length) console.log("DEMO-FAILED", JSON.stringify(job.failed.slice(0, 60)));
      expect(job.failed).toEqual([]);
      if (job.state === "none") break;
    }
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
