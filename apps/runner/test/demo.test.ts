// The fixture's demo (products/fixture/demo, core's demo job; stage 92 Part D) loaded into a
// fresh client with the fixture product's packs, through the real host and sandbox: on top of the
// product's setup (stage 91 step 6), as the admin who pressed Load, a part at a time until done;
// its paid parts through the pretend provider, one charge failing; a second load changes nothing;
// Clear removes exactly what it made, never what setup made; a client on another product and a
// live client refuse it.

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
import { type CrmDb, jsonColumn } from "@composable-os/db";
import { previewCopyOf } from "@composable-os/db/client-draft";
import { env } from "@composable-os/db/testing/env";
import { productById } from "@composable-os/products/built";
import { sql } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import Runner from "../src/runner.ts";
import { setPreset } from "./automation-fixture.ts";
import { rawSql } from "./database.ts";
import { executionContext } from "./execution-context.ts";
import { createAdmin, db, host, install, source } from "./helpers.ts";
import { drainJobs, waitDelivered } from "./jobs.ts";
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
    if ((job as Job & { waiting?: boolean }).waiting) {
      // A step waits on the provider's events, which the worker delivers as connection-event jobs
      // (stage 73 step 4): run what is due, as the worker process does beside web.
      await drainJobs();
      await new Promise((r) => setTimeout(r, 1_000));
    }
  }
  throw new Error("demo never finished");
}

beforeAll(async () => {
  // The runner's main module starts the deployment (startRunner) when first loaded, which sets the
  // test environment from the suite's own (not one): it is loaded before this file marks it one.
  await new Runner(executionContext(), env as Env).ping();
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

  it("then the pretend provider's events make memberships, and a charge fails", async () => {
    // The pretend provider's events arrive in their own time, as a real provider's do: the
    // memberships they make follow the load, and then a charge fails.
    await waitDelivered(
      async () =>
        expect(
          await count("SELECT count(*) AS n FROM x_memberships_membership WHERE status = 'active'"),
        ).toBeGreaterThan(0),
      { timeout: 120_000, interval: 1_000 },
    );
    await waitDelivered(
      async () =>
        expect(
          await count("SELECT count(*) AS n FROM core_subscription WHERE state = 'past_due'"),
        ).toBeGreaterThan(0),
      { timeout: 120_000, interval: 1_000 },
    );
  }, 300_000);

  // Stage 87 step 2 (ADR 1091): the builder's preview copy of the demo, and how long it holds
  // live writes: a schema beside live's, made in one unit holding live's lock.
  it("is copied whole for the builder's preview, and says how long live was held", async () => {
    const copy = previewCopyOf(env);
    if (!copy) throw new Error("the run gives env a preview copy (postgres-env-db.ts)");
    const filled = await copy.fill();
    const copyDb = copy.environment<{ DB: CrmDb }>().DB;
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
    await waitDelivered(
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

  it("writes a history in bulk only for a demo that is loading", async () => {
    const stage = (name: string) => ({ key: `bulk:${name}`, values: { name } });
    const write = (actor: "human" | "automation") =>
      invokeByName(
        "demo.records",
        {
          object: "bookings.label",
          create: [stage("Bulk one"), { key: "bulk:bad", values: {} }],
        },
        { ...staff(), actor },
      ) as Promise<{ results: { key: string; id: string }[]; refused: string[] }>;
    const job = () =>
      rawSql.run(
        "INSERT INTO core_demo_job (dataset, cursor, total, anchor, timezone, currency, seed, finished_at, started_by, started_at) VALUES ('bulk', 0, 1, '2027-01-01', 'UTC', 'AUD', 1, NULL, ?, ?)",
        admin.id,
        new Date().toISOString(),
      );
    await expect(write("automation")).rejects.toMatchObject({ code: "forbidden" });
    await job();
    try {
      await expect(write("human")).rejects.toMatchObject({ code: "forbidden" });
      const { results, refused } = await write("automation");
      expect(results.map((r) => r.key)).toEqual(["bulk:Bulk one"]);
      expect(refused).toHaveLength(1);
      await run("record.delete", { object: "bookings.label", id: results[0]?.id });
    } finally {
      await rawSql.run("DELETE FROM core_demo_job WHERE dataset = 'bulk'");
    }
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
