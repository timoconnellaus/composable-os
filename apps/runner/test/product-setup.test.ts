// A product's setup at install (stage 91 step 2, ADRs 1160 and 1161): the host runs each entry of
// the client's product's setup as one operation call, as the system user with origin
// `product-setup`, after its packs install, and keeps what each did in `core_product_setup`; a
// later run does only what is due (Part C). The packs, the install, the operations and the ledger
// are the real ones; the products are the fixture (products/fixture) and small variants of
// it, each under its own id so the ledger keeps them apart in this file's one database.

import {
  type ActingUser,
  beginProductSetup,
  dryRunProductSetup,
  type ExtensionHost,
  installShippedExtensions,
  NOT_AN_UPGRADE,
  type ProductSetupRun,
  runProductSetup,
  SETUP_START_KEY,
  seedRecordId,
} from "@composable-os/core";
import { jsonColumn, jsonColumnOf } from "@composable-os/db";
import type { Product, SetupEntry } from "@composable-os/products";
import { productById } from "@composable-os/products/built";
import { beforeAll, describe, expect, it } from "vitest";
import { shippedExtensions } from "../src/extensions/shipped-list.ts";
import { rawSql } from "./database.ts";
import { call, createAdmin, db, host } from "./helpers.ts";

/** The fixture product (products/fixture), as the build carries it. */
const fixtureProduct = productById("fixture") as Product;
const PACKS = fixtureProduct.packs.join(",");

/** The extension host of a deployment of the fixture product: its packs, Jobs among them. */
const deployment: ExtensionHost = {
  ...host,
  shipped: async () =>
    (await shippedExtensions({ COS_PACKS: PACKS })).map(({ files: _files, ...meta }) => meta),
  commitShipped: async (id) => {
    const pack = (await shippedExtensions({ COS_PACKS: PACKS })).find((p) => p.id === id);
    if (!pack) throw new Error(`No shipped extension ${id}`);
    return host.commit({
      id,
      files: pack.files,
      message: `Shipped ${id} ${pack.version}`,
      author: { name: "Composable OS", email: "release@composableos.dev" },
    });
  },
};

let admin: ActingUser;

const run = (product: { id: string; setup?: readonly SetupEntry[] }) =>
  runProductSetup({ db, product, extensionHost: deployment });

const outcomes = (r: ProductSetupRun) =>
  Object.fromEntries(r.results.map((x) => [x.key, x.outcome]));

async function ledger(product: string) {
  const results = await rawSql.all<{
    key: string;
    kind: string;
    made: string | null;
    entry_hash: string | null;
    shipped_hash: string | null;
    values_hash: string | null;
    state: string;
    reason: string | null;
  }>(
    "SELECT key, kind, made, entry_hash, shipped_hash, values_hash, state, reason FROM core_product_setup WHERE product = ? ORDER BY key",
    product,
  );
  return Object.fromEntries(results.map((r) => [r.key, r]));
}

const madeId = (row: { made: string | null } | undefined) =>
  (jsonColumn(row?.made ?? "null") as { id?: string } | null)?.id ?? null;

const getRecord = (object: string, id: string) =>
  call<{ values: Record<string, unknown> }>(admin, "record.get", { object, id });

/** Every pipeline and stage of Jobs: what the setups here make. */
const RECORDS =
  "SELECT (SELECT count(*) FROM x_jobs_pipeline) + (SELECT count(*) FROM x_jobs_stage) AS n";

async function count(sql: string): Promise<number> {
  return (await rawSql.first<{ n: number }>(sql))?.n ?? 0;
}

beforeAll(async () => {
  admin = await createAdmin();
});

describe("a product's setup on a new business", () => {
  it("is decided new before the packs install, and runs every entry once, as the system user", async () => {
    // A database with nothing installed and no record of an install is a new business.
    expect(await beginProductSetup(db, fixtureProduct.id)).toBe("new");
    const installed = await installShippedExtensions({ db, host: deployment });
    expect(installed.filter((r) => r.outcome === "failed")).toEqual([]);

    // The dry run (the builder's simulation) first: every entry would apply, and nothing is written.
    const records = await count(RECORDS);
    const dry = await dryRunProductSetup({
      db,
      product: fixtureProduct,
      extensionHost: deployment,
    });
    // An entry naming a pack record an earlier entry would make is deferred to the real run (the
    // simulation's overlay holds core's records only); every other entry would apply.
    expect(Object.fromEntries(dry.map((r) => [r.key, r.outcome]))).toEqual({
      "pipeline:small": "applied",
      "stage:small:booked": "deferred",
      "stage:small:done": "deferred",
      "jobs:projects-renamed": "applied",
      "jobs:settings": "deferred",
      "core:assistant": "applied",
      "leads:source:site-board": "applied",
      "stage:trades:inspection": "applied",
    });
    expect(dry.map((r) => r.key)).toEqual(fixtureProduct.setup?.map((e) => e.key));
    expect(await count(RECORDS)).toBe(records);
    expect(await count("SELECT count(*) AS n FROM core_product_setup WHERE key != '$start'")).toBe(
      0,
    );

    const first = await run(fixtureProduct);
    expect(first.start).toBe("new");
    expect(first.results.filter((r) => r.outcome !== "applied")).toEqual([]);
    const rows = await ledger(fixtureProduct.id);
    for (const entry of fixtureProduct.setup ?? []) {
      expect(rows[entry.key], entry.key).toMatchObject({ state: "applied", reason: null });
      expect(rows[entry.key]?.entry_hash).toBe(rows[entry.key]?.shipped_hash);
    }
    // A clean first run makes the business a running one: a later new entry is an upgrade's.
    expect(rows[SETUP_START_KEY]).toMatchObject({ kind: "start", state: "running" });

    // What it made is the business's: the pipeline, its stages ($ref), the seed renamed, settings.
    const pipeline = madeId(rows["pipeline:small"]);
    expect(pipeline).toBeTruthy();
    const booked = await getRecord("jobs.stage", madeId(rows["stage:small:booked"]) as string);
    expect(booked.values).toMatchObject({ name: "Booked", pipeline, type: "open" });
    const projects = await getRecord("jobs.pipeline", seedRecordId("jobs", "pipeline", "projects"));
    expect(projects.values.name).toBe("Fit-outs");
    const jobs = await call<{ items: { values: Record<string, unknown> }[] }>(
      admin,
      "extensionSettings.list",
      { extension: "jobs" },
    );
    expect(jobs.items[0]?.values.defaultPipeline).toBe(pipeline);
    // Core's setting is written as the entry says (the default's own words: the fixture's).
    const named = await rawSql.first<{ value: string }>(
      "SELECT value FROM core_settings WHERE key = 'assistant_name'",
    );
    expect(jsonColumnOf(db, named?.value ?? "null")).toBe("Assistant");

    // Every call is audited as the system user, origin product-setup, with the entry's key.
    const audit = await rawSql.all<{ operation: string; user_id: string; origin: string }>(
      "SELECT operation, user_id, origin FROM core_audit WHERE origin ->> 'automationId' = 'product-setup' AND operation != 'record.get' AND operation NOT LIKE '%.list' AND operation != 'settings.get'",
    );
    const byKey = new Map(
      audit.map((a) => [(jsonColumn(a.origin) as { setupKey: string }).setupKey, a]),
    );
    for (const entry of fixtureProduct.setup ?? []) {
      const row = byKey.get(entry.key);
      expect(row, entry.key).toBeDefined();
      expect(row?.user_id).toBe("system");
      expect(jsonColumn(row?.origin ?? "{}")).toMatchObject({ surface: "system" });
    }
    expect(byKey.get("leads:source:site-board")?.operation).toBe("fieldOptions.add");

    // A second run changes nothing: no write is made, and the ledger is as it was.
    const writes = () =>
      count(
        "SELECT count(*) AS n FROM core_audit WHERE origin ->> 'automationId' = 'product-setup' AND operation IN ('record.create', 'record.update', 'extensionSettings.update', 'settings.update', 'fieldOptions.add')",
      );
    const before = await writes();
    const second = await run(fixtureProduct);
    expect(new Set(Object.values(outcomes(second)))).toEqual(new Set(["unchanged"]));
    expect(await ledger(fixtureProduct.id)).toEqual(rows);
    expect(await writes()).toBe(before);
    // It installs every pack: about 10 s on a quick machine, twice that on a busy one.
  }, 60_000);

  it("an upgrade entry with find makes nothing where the business has the record already", async () => {
    // The fixture's Inspection stage is on the Trades pipeline now (the run above made it). A
    // business moved onto a product with the same upgrade entry finds it and makes no second.
    const moved = { id: "fixture-moved", setup: fixtureProduct.setup };
    expect(await beginProductSetup(db, moved.id)).toBe("running");
    const result = await run(moved);
    expect(result.start).toBe("running");
    const by = outcomes(result);
    expect(by["stage:trades:inspection"]).toBe("skipped");
    expect((await ledger(moved.id))["stage:trades:inspection"]?.reason).toBe("found");
    const inspections = await call<{ items: unknown[] }>(admin, "record.list", {
      object: "jobs.stage",
      filter: { and: [{ field: "name", op: "eq", value: "Inspection" }] },
    });
    expect(inspections.items).toHaveLength(1);
  });
});

describe("a business moved onto a product (cos client product set)", () => {
  it("is a running business: only the product's upgrade entries apply", async () => {
    // The database has packs installed and another product's ledger: it is running.
    const product = {
      id: "moved-onto",
      setup: [
        {
          key: "pipeline:moved",
          record: { object: "jobs.pipeline", values: { name: "Moved pipeline" } },
        },
        {
          key: "pipeline:moved-upgrade",
          upgrade: true,
          record: {
            object: "jobs.pipeline",
            values: { name: "Moved upgrade" },
            find: { name: "Moved upgrade" },
          },
        },
      ] satisfies SetupEntry[],
    };
    expect(await beginProductSetup(db, product.id)).toBe("running");
    const result = await run(product);
    expect(outcomes(result)).toEqual({
      "pipeline:moved": "skipped",
      "pipeline:moved-upgrade": "applied",
    });
    const rows = await ledger(product.id);
    expect(rows["pipeline:moved"]).toMatchObject({ state: "skipped", reason: NOT_AN_UPGRADE });
    expect(rows["pipeline:moved"]?.made).toBeNull();
    // Run again: still skipped, never applied.
    expect(outcomes(await run(product))).toEqual({
      "pipeline:moved": "unchanged",
      "pipeline:moved-upgrade": "unchanged",
    });
  });
});

describe("setup after a business has started (Part C)", () => {
  const v1 = [
    {
      key: "pipeline:c",
      record: {
        object: "jobs.pipeline",
        values: { name: "Part C", position: 7, description: "First words." },
      },
    },
    {
      key: "stage:c:one",
      record: {
        object: "jobs.stage",
        values: { name: "One", pipeline: { $ref: "pipeline:c" }, position: 1, type: "open" },
      },
    },
    {
      key: "stage:c:two",
      record: {
        object: "jobs.stage",
        values: { name: "Two", pipeline: { $ref: "pipeline:c" }, position: 2, type: "open" },
      },
    },
    {
      key: "core:assistant",
      settings: { pack: "core", values: { assistantName: "Pat" } },
    },
    {
      key: "jobs:default",
      settings: { pack: "jobs", values: { defaultPipeline: { $ref: "pipeline:c" } } },
    },
    {
      key: "leads:source:c",
      call: {
        op: "fieldOptions.add",
        input: { object: "leads.lead", field: "source", label: "Part C board" },
      },
    },
  ] satisfies SetupEntry[];

  // The product's next release: it changes every entry, drops the core setting, and adds two.
  const v2 = [
    {
      key: "pipeline:c",
      record: {
        object: "jobs.pipeline",
        values: { name: "Part C", position: 7, description: "Second words." },
      },
    },
    {
      key: "stage:c:one",
      record: {
        object: "jobs.stage",
        values: { name: "One", pipeline: { $ref: "pipeline:c" }, position: 10, type: "open" },
      },
    },
    {
      key: "stage:c:two",
      record: {
        object: "jobs.stage",
        values: { name: "Two", pipeline: { $ref: "pipeline:c" }, position: 20, type: "open" },
      },
    },
    {
      key: "jobs:default",
      settings: { pack: "jobs", values: { defaultPipeline: { $seed: "jobs.pipeline.trades" } } },
    },
    {
      key: "leads:source:c",
      call: {
        op: "fieldOptions.add",
        input: { object: "leads.lead", field: "source", label: "Part C board, renamed" },
      },
    },
    {
      key: "stage:c:three",
      record: {
        object: "jobs.stage",
        values: { name: "Three", pipeline: { $ref: "pipeline:c" }, position: 3, type: "open" },
      },
    },
    {
      key: "stage:c:review",
      upgrade: true,
      record: {
        object: "jobs.stage",
        values: { name: "Review", pipeline: { $ref: "pipeline:c" }, position: 4, type: "open" },
        find: { name: "Review", pipeline: { $ref: "pipeline:c" } },
      },
    },
  ] satisfies SetupEntry[];

  const ID = "part-c";

  it("v1 applies to the new business", async () => {
    await beginProductSetup(db, ID, { as: "new" });
    const first = await run({ id: ID, setup: v1 });
    expect(first.results.filter((r) => r.outcome !== "applied")).toEqual([]);
    expect(new Set(Object.values(outcomes(first)))).toEqual(new Set(["applied"]));
  });

  it("follows the product where untouched, leaves what was edited or deleted, keeps what is dropped, and adds only upgrades", async () => {
    const rows = await ledger(ID);
    const stageOne = madeId(rows["stage:c:one"]) as string;
    const stageTwo = madeId(rows["stage:c:two"]) as string;
    const pipeline = madeId(rows["pipeline:c"]) as string;
    // The business edits stage One's name and deletes stage Two.
    await call(admin, "record.update", {
      object: "jobs.stage",
      id: stageOne,
      values: { name: "First" },
    });
    await call(admin, "record.delete", { object: "jobs.stage", id: stageTwo });

    const second = await run({ id: ID, setup: v2 });
    expect(second.start).toBe("running");
    expect(outcomes(second)).toEqual({
      // Untouched: updated in place.
      "pipeline:c": "updated",
      "jobs:default": "updated",
      // Edited, or deleted: left.
      "stage:c:one": "left",
      "stage:c:two": "left",
      // A changed call never runs again.
      "leads:source:c": "unchanged",
      // New, not an upgrade: not for a running business.
      "stage:c:three": "skipped",
      // New, an upgrade: applied.
      "stage:c:review": "applied",
      // Dropped: kept.
      "core:assistant": "kept",
    });
    expect((await getRecord("jobs.pipeline", pipeline)).values.description).toBe("Second words.");
    const one = await getRecord("jobs.stage", stageOne);
    expect(one.values).toMatchObject({ name: "First", position: 1 });
    const jobs = await call<{ items: { values: Record<string, unknown> }[] }>(
      admin,
      "extensionSettings.list",
      { extension: "jobs" },
    );
    expect(jobs.items[0]?.values.defaultPipeline).toBe(seedRecordId("jobs", "pipeline", "trades"));
    // What the dropped entry set stays.
    expect((await call<{ assistantName: string }>(admin, "settings.get", {})).assistantName).toBe(
      "Pat",
    );

    const after = await ledger(ID);
    // The ledger notes the product's version of what the business edited.
    expect(after["stage:c:one"]?.state).toBe("applied");
    expect(after["stage:c:one"]?.shipped_hash).not.toBe(after["stage:c:one"]?.entry_hash);
    expect(after["pipeline:c"]?.shipped_hash).toBe(after["pipeline:c"]?.entry_hash);
    expect(after["leads:source:c"]?.entry_hash).toBe(rows["leads:source:c"]?.entry_hash);
    expect(after["core:assistant"]?.state).toBe("kept");
    expect(after["stage:c:three"]).toMatchObject({ state: "skipped", reason: NOT_AN_UPGRADE });
    // The upgrade's stage is on the business's own pipeline.
    const review = await getRecord("jobs.stage", madeId(after["stage:c:review"]) as string);
    expect(review.values).toMatchObject({ name: "Review", pipeline });
    // The edited copy stays left at the next run, and nothing else moves.
    expect(new Set(Object.values(outcomes(await run({ id: ID, setup: v2 }))))).toEqual(
      new Set(["unchanged", "left"]),
    );
  });

  it("applies a new entry to a new business on the same release", async () => {
    const fresh = "part-c-new";
    await beginProductSetup(db, fresh, { as: "new" });
    // The new business's own option label, so the call does not meet the other's.
    const setup = v2.map((e) =>
      e.key === "leads:source:c"
        ? {
            ...e,
            call: {
              op: "fieldOptions.add",
              input: { object: "leads.lead", field: "source", label: "Part C new" },
            },
          }
        : e,
    );
    const result = await run({ id: fresh, setup });
    expect(outcomes(result)["stage:c:three"]).toBe("applied");
    expect(result.results.filter((r) => r.outcome !== "applied")).toEqual([]);
  });
});

describe("a setup entry that fails", () => {
  it("is failed in the dry run and the ledger with why, keeps the business new, and is tried again", async () => {
    const ID = "failing";
    const bad = [
      { key: "pipeline:f", record: { object: "jobs.pipeline", values: { name: "F" } } },
      {
        key: "stage:f:bad",
        record: {
          object: "jobs.stage",
          values: {
            name: "Bad",
            pipeline: { $seed: "jobs.pipeline.projects" },
            position: 9,
            type: "nearly",
          },
        },
      },
    ] satisfies SetupEntry[];
    const dry = await dryRunProductSetup({
      db,
      product: { id: ID, setup: bad },
      extensionHost: deployment,
    });
    expect(dry[0]).toEqual({ key: "pipeline:f", outcome: "applied" });
    expect(dry[1]).toMatchObject({ key: "stage:f:bad", outcome: "failed" });

    await beginProductSetup(db, ID, { as: "new" });
    const first = await run({ id: ID, setup: bad });
    expect(outcomes(first)).toEqual({ "pipeline:f": "applied", "stage:f:bad": "failed" });
    const rows = await ledger(ID);
    expect(rows["stage:f:bad"]?.state).toBe("failed");
    expect(rows["stage:f:bad"]?.reason).toBeTruthy();
    // Still a new business: a run with a failure did not settle it.
    expect(rows[SETUP_START_KEY]?.state).toBe("new");

    // The product's fix (the same key, a new value) is tried again; the applied entry is not.
    const fixed = bad.map((e) =>
      e.key === "stage:f:bad"
        ? { ...e, record: { ...e.record, values: { ...e.record.values, type: "open" } } }
        : e,
    ) as SetupEntry[];
    const second = await run({ id: ID, setup: fixed });
    expect(outcomes(second)).toEqual({ "pipeline:f": "unchanged", "stage:f:bad": "applied" });
    expect((await ledger(ID))[SETUP_START_KEY]?.state).toBe("running");
  });

  it("a reference to an entry that made nothing fails with the key it names", async () => {
    const ID = "dangling";
    await beginProductSetup(db, ID, { as: "running" });
    const setup = [
      { key: "pipeline:d", record: { object: "jobs.pipeline", values: { name: "D" } } },
      {
        key: "stage:d",
        upgrade: true,
        record: {
          object: "jobs.stage",
          values: { name: "Day one", pipeline: { $ref: "pipeline:d" }, position: 1, type: "open" },
        },
      },
    ] satisfies SetupEntry[];
    const result = await run({ id: ID, setup });
    expect(result.results[1]).toMatchObject({ key: "stage:d", outcome: "failed" });
    expect(result.results[1]?.reason).toContain("pipeline:d");
  });
});

it("invokes nothing for a product without setup", async () => {
  await beginProductSetup(db, "empty", { as: "new" });
  expect((await run({ id: "empty" })).results).toEqual([]);
  // The empty product's first run settles it, so setup added by a later release is upgrades only.
  expect((await ledger("empty"))[SETUP_START_KEY]?.state).toBe("running");
});
