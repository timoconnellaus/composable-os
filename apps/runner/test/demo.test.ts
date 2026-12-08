// The fixture's demo (products/fixture/demo, core's demo job; stage 92 Part D) loaded into a
// fresh client with the fixture product's packs, through the real host and sandbox: on top of the
// product's setup (stage 91 step 6), as the admin who pressed Load, a part at a time until done;
// its paid parts through the pretend provider, one charge failing; a second load changes nothing;
// Clear removes exactly what it made, never what setup made; a client on another product and a
// live client refuse it.

import { env } from "cloudflare:workers";
import {
  type ActingUser,
  beginProductSetup,
  currentProduct,
  type ExtensionHost,
  type InvocationContext,
  invokeByName,
  refreshSchemaRegistry,
  runProductSetup,
  setDeployedProduct,
  setDeployedTestEnvironment,
} from "@composable-os/core";
import { type CrmDb, createCrmDb, jsonColumn } from "@composable-os/db";
import { type ClientDb, type ClientDbSnapshot, clientDatabase } from "@composable-os/db/client-db";
import {
  copyObjectName,
  fillCopy,
  fillCopyFromSnapshot,
  previewCopyOf,
  type SnapshotSource,
} from "@composable-os/db/client-draft";
import { clientDbHold } from "@composable-os/db/sql-export";
import { productById } from "@composable-os/products/built";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { setPreset } from "./automation-fixture.ts";
import { dialect, rawSql } from "./database.ts";
import { createAdmin, db, host, install, source } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

/** The fixture product's packs, each as the release carries it. */
const FIXTURE_PACKS = [...(productById("fixture")?.packs ?? [])];
const PACKS = Object.fromEntries(FIXTURE_PACKS.map((id) => [id, packFiles(id)]));

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [
    ...(await host.shipped()).filter((s) => !(s.id in PACKS)),
    ...FIXTURE_PACKS.map((id) => ({ id, version: "0.1.0" })),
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
    const job = await run<Job>("demo.step", { dataset: "fixture" });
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
  for (const id of FIXTURE_PACKS) await run("extension.install", { id, shipped: true });
  await refreshSchemaRegistry(db.query);
  await run("settings.update", { timezone: "Australia/Sydney", baseCurrency: "AUD" }).catch(
    () => undefined,
  );
  setDeployedProduct({ COS_PRODUCT: "fixture" });
  setDeployedTestEnvironment({ COS_TEST_ENVIRONMENT: "true" });
  // A new business on the fixture: its product's setup runs once its packs are in (stage 91), as
  // cos-runner's install runs it. Then the business deletes one set-up record (the Booked stage),
  // so the demo meets both cases.
  const product = currentProduct();
  if (product?.id !== "fixture") throw new Error("the fixture product is current");
  await beginProductSetup(db, product.id, { as: "new" });
  const setup = await runProductSetup({ db, product, extensionHost: shippedHost });
  expect(setup.results.filter((r) => r.outcome !== "applied")).toEqual([]);
  await run("record.delete", { object: "jobs.stage", id: await setUpId("stage:small:booked") });
}, 300_000);

/** The record the fixture's setup entry `key` made, from its ledger. */
async function setUpId(key: string): Promise<string> {
  const row = await rawSql.first<{ made: string }>(
    "SELECT made FROM core_product_setup WHERE product = 'fixture' AND key = ?",
    key,
  );
  return (jsonColumn(row?.made ?? "{}") as { id: string }).id;
}

afterAll(() => {
  setDeployedProduct(null);
  setDeployedTestEnvironment(null);
});

const count = async (sql: string) => Number((await rawSql.first<{ n: number }>(sql))?.n ?? 0);

describe("the fixture's demo", () => {
  let loaded: Job;

  it("loads through the host's operations, a part at a time, on top of setup", async () => {
    loaded = await loadAll();
    // The pretend provider's events arrive in their own time, as a real provider's do: the
    // memberships they make follow the load, and then a charge fails.
    await vi.waitFor(
      async () =>
        expect(
          await count("SELECT count(*) AS n FROM x_memberships_membership WHERE status = 'active'"),
        ).toBeGreaterThan(0),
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
    expect(loaded.records).toBeGreaterThan(0);
    // On top of setup: the set-up record setup made is used, kept, never made again; the one the
    // business deleted is made by the demo from the fixture's setup entry, as the demo's own.
    const marks = await rawSql.all<{ step_key: string; object_type: string; record_id: string }>(
      "SELECT step_key, object_type, record_id FROM core_demo_records WHERE step_key LIKE '$setup:%' ORDER BY step_key",
    );
    const byKey = Object.fromEntries(marks.map((m) => [m.step_key.slice("$setup:".length), m]));
    expect(byKey["pipeline:small"]).toMatchObject({
      object_type: "kept",
      record_id: await setUpId("pipeline:small"),
    });
    expect(byKey["stage:small:booked"]).toMatchObject({ object_type: "jobs.stage" });
    expect(byKey["stage:small:booked"]?.record_id).not.toBe(await setUpId("stage:small:booked"));
    // The job is on the pipeline setup made, at the stage the demo made in place of the deleted one.
    const job = await rawSql.first<{
      pipeline: string;
      stage: string;
    }>("SELECT pipeline, stage FROM x_jobs_job");
    expect(job).toEqual({
      pipeline: await setUpId("pipeline:small"),
      stage: byKey["stage:small:booked"]?.record_id,
    });
    // Its result says what stays empty, and nothing about payments (none were skipped).
    const status = await run<{ datasets: { gaps: string[] }[] }>("demo.status", {});
    expect(status.datasets[0]?.gaps.join(" ")).toContain("Inbox");
    expect(status.datasets[0]?.gaps.join(" ")).not.toContain("Memberships");
  }, 1_800_000);

  // Stage 87 step 2 (ADR 1091): the builder's preview copy of the demo, and how long it holds
  // live writes. On D1 (the suite's default) the copy is unheld and the time is the export and
  // import's; with COS_TEST_DB=client-db it is a ClientDb copied under the live database's hold.
  it("is copied whole for the builder's preview, and says how long live was held", async () => {
    if (dialect === "postgres") {
      // On Postgres the copy is a schema beside live's, made in one unit holding live's lock.
      const copy = previewCopyOf(env);
      if (!copy) throw new Error("the Postgres run gives env a preview copy (postgres-env-db.ts)");
      const filled = await copy.fill();
      const copyDb = createCrmDb(copy.environment<{ DB: CrmDb }>().DB);
      for (const table of ["core_person", "core_audit", "x_jobs_job"]) {
        const live = await count(`SELECT count(*) AS n FROM ${table}`);
        const { rows } = await sql<{
          n: number;
        }>`SELECT count(*) AS n FROM ${sql.table(table)}`.execute(copyDb.query);
        expect(Number(rows[0]?.n), table).toBe(live);
      }
      expect(filled.method).toBe("schema");
      expect(filled.heldMs).toBeGreaterThan(0);
      await copy.discard();
      return;
    }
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
    for (const table of ["core_person", "core_audit", "x_jobs_job"]) {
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
    const again = await run<Job>("demo.step", { dataset: "fixture" });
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
      const job = await run<{ state: string; waiting: boolean; failed: string[] }>("demo.clear", {
        dataset: "fixture",
      });
      expect(job.failed).toEqual([]);
      if (job.state === "none") break;
      if (job.waiting) await new Promise((r) => setTimeout(r, 1_000));
    }
    // The subscriptions it started are ended (through the provider, whose event arrives in its
    // own time), and the pretend provider's connection it made is gone.
    await vi.waitFor(
      async () =>
        expect(
          await count(
            "SELECT count(*) AS n FROM core_subscription WHERE state IN ('active', 'trialing', 'past_due') AND NOT cancel_at_period_end",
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
    expect(await count("SELECT count(*) AS n FROM x_jobs_job WHERE deleted_at IS NULL")).toBe(0);
    // What it did not make is still there: the set-up record setup made among it; the stage the
    // demo made in place of the deleted one is gone with it.
    expect(await count(`SELECT count(*) AS n FROM core_person WHERE id = '${before.id}'`)).toBe(1);
    expect(
      await count(
        `SELECT count(*) AS n FROM x_jobs_pipeline WHERE id = '${await setUpId("pipeline:small")}' AND deleted_at IS NULL`,
      ),
    ).toBe(1);
    expect(
      await count(
        `SELECT count(*) AS n FROM x_jobs_stage WHERE pipeline = '${await setUpId("pipeline:small")}' AND deleted_at IS NULL`,
      ),
    ).toBe(1);
  }, 1_800_000);

  it("is offered only to a business on the fixture product", async () => {
    setDeployedProduct({ COS_PRODUCT: "fixture-b" });
    try {
      const status = await run<{ datasets: unknown[] }>("demo.status", {});
      expect(status.datasets).toEqual([]);
      await expect(run("demo.step", { dataset: "fixture" })).rejects.toMatchObject({
        code: "invalid_input",
      });
    } finally {
      setDeployedProduct({ COS_PRODUCT: "fixture" });
    }
    const status = await run<{ datasets: { dataset: string }[] }>("demo.status", {});
    expect(status.datasets.map((d) => d.dataset)).toEqual(["fixture"]);
  });

  it("is refused on a live client", async () => {
    setDeployedTestEnvironment(null);
    try {
      await expect(run("demo.step", { dataset: "fixture" })).rejects.toMatchObject({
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
  objects: { note: { label: "Note", plural: "Notes", titleField: "name", fields: { name: { type: "text", label: "Name" } } } },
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
    const row = await rawSql.first<{ created_at: string }>(
      "SELECT created_at FROM x_stampers_note WHERE id = ?",
      out.id,
    );
    expect(Date.now() - Date.parse(row?.created_at ?? "")).toBeLessThan(60_000);
    const audit = await rawSql.first<{ origin: string }>(
      "SELECT origin FROM core_audit WHERE operation = 'record.create' ORDER BY at DESC, id DESC LIMIT 1",
    );
    expect(audit?.origin).not.toContain("carried");
  });
});
