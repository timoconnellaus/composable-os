// A product's setup on a client that lacks a pack the setup needs, and a setup that keeps failing
// (stage 91 step 2 follow-up, ADR 1161 as amended 2026-12-03). A client whose explicit pack list
// is narrower than its product's (a client named by its old preset, a deployment's own COS_PACKS)
// gets the entries it cannot run skipped, `pack-missing`, never failed: the install is recorded,
// and each such entry runs once its pack is installed. A setup entry that does fail is recorded
// with a time to try again, backing off, so it is not run on every request.

import {
  type ActingUser,
  beginProductSetup,
  PACK_MISSING,
  refreshSchemaRegistry,
  runProductSetup,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it } from "vitest";
import type { SetupEntry } from "../../../products/src/index.ts";
import {
  recordInstall,
  SETUP_RETRY_FIRST_MS,
  SETUP_RETRY_MAX_MS,
  setupRetryDelay,
  stampedInstall,
} from "../src/extensions/shipped-stamp.ts";
import { rawSql } from "./database.ts";
import { call, createAdmin, db, host, install, source } from "./helpers.ts";

let admin: ActingUser;

beforeAll(async () => {
  admin = await createAdmin();
});

/** A pack the client does not have until the test installs it. */
const KIT = source(
  "kit",
  `label: "Kit (fixture)",
  objects: {
    shelf: { label: "Shelf", plural: "Shelves", titleField: "name", fields: { name: { type: "text", label: "Name" } } },
    box: { label: "Box", plural: "Boxes", titleField: "name", fields: {
      name: { type: "text", label: "Name" },
      shelf: { type: "relation", label: "Shelf", to: "kit.shelf" },
    } },
  },
  permissions: { write: ["kit.shelf", "kit.box"], modules: ["ops"] },`,
);

const product = {
  id: "kit-product",
  setup: [
    { key: "core:assistant", settings: { pack: "core", values: { assistantName: "Robin" } } },
    { key: "kit:shelf", record: { object: "kit.shelf", values: { name: "Top shelf" } } },
    {
      key: "kit:box",
      record: { object: "kit.box", values: { name: "Spares", shelf: { $ref: "kit:shelf" } } },
    },
  ] satisfies SetupEntry[],
};

async function ledger() {
  const results = await rawSql.all<{ key: string; state: string; reason: string | null }>(
    "SELECT key, state, reason FROM core_product_setup WHERE product = ? ORDER BY key",
    product.id,
  );
  return Object.fromEntries(results.map((r) => [r.key, { state: r.state, reason: r.reason }]));
}

describe("a setup entry needing a pack the client does not have", () => {
  it("is skipped, not failed, so the run is clean; it runs once the pack is installed", async () => {
    expect(await beginProductSetup(db, product.id, { as: "new" })).toBe("new");
    const first = await runProductSetup({ db, product, extensionHost: host });
    expect(first.results).toEqual([
      { key: "core:assistant", outcome: "applied" },
      { key: "kit:shelf", outcome: "skipped", reason: `${PACK_MISSING}: kit` },
      { key: "kit:box", outcome: "skipped", reason: `${PACK_MISSING}: kit` },
    ]);
    // Nothing failed: the run settles the business as running, and the install can be recorded.
    expect(first.results.some((r) => r.outcome === "failed")).toBe(false);
    expect((await ledger()).$start).toEqual({ state: "running", reason: null });
    expect((await ledger())["kit:shelf"]).toEqual({
      state: "skipped",
      reason: "pack-missing: kit",
    });

    // A second run without the pack writes nothing new.
    const again = await runProductSetup({ db, product, extensionHost: host });
    expect(again.results.map((r) => r.outcome)).toEqual(["unchanged", "skipped", "skipped"]);

    // The pack arrives (its packs changed, so the install runs again): the entries it waited for
    // run now, though the business is running, since it took them when they first came.
    await install(admin, "kit", KIT);
    await refreshSchemaRegistry(db.query);
    const later = await runProductSetup({ db, product, extensionHost: host });
    expect(later.results.map((r) => [r.key, r.outcome])).toEqual([
      ["core:assistant", "unchanged"],
      ["kit:shelf", "applied"],
      ["kit:box", "applied"],
    ]);
    const boxes = await call<{ items: { values: Record<string, unknown> }[] }>(
      admin,
      "record.list",
      { object: "kit.box" },
    );
    expect(boxes.items).toHaveLength(1);
    expect(boxes.items[0]?.values.shelf).toBeTruthy();
  });

  it("an entry new to a running business is still only an upgrade's, whatever its pack", async () => {
    const withMore = {
      ...product,
      setup: [
        ...product.setup,
        { key: "kit:shelf:low", record: { object: "kit.shelf", values: { name: "Low shelf" } } },
      ] satisfies SetupEntry[],
    };
    const run = await runProductSetup({ db, product: withMore, extensionHost: host });
    expect(run.results.at(-1)).toEqual({
      key: "kit:shelf:low",
      outcome: "skipped",
      reason: "not-an-upgrade",
    });
  });
});

describe("a setup that keeps failing", () => {
  // A single-client deployment's environment: its list is this test's own.
  const deployment = env as unknown as { COS_PACKS?: string };
  const holds = async () => true;

  it("records the install with a time to try again, backing off from five minutes to six hours", async () => {
    expect(setupRetryDelay(1)).toBe(SETUP_RETRY_FIRST_MS);
    expect(setupRetryDelay(2)).toBe(2 * SETUP_RETRY_FIRST_MS);
    expect(setupRetryDelay(3)).toBe(4 * SETUP_RETRY_FIRST_MS);
    expect(setupRetryDelay(30)).toBe(SETUP_RETRY_MAX_MS);

    const t0 = new Date("2026-12-03T10:00:00.000Z");
    const at = (ms: number) => new Date(t0.getTime() + ms);
    await recordInstall(db, deployment, [], { setupFailed: true, now: t0 });
    // Answered from the record until the wait is over: no install, no setup, per request.
    expect(await stampedInstall(db, deployment, holds, at(60_000))).toEqual([]);
    expect(await stampedInstall(db, deployment, holds, at(SETUP_RETRY_FIRST_MS))).toBeNull();

    // It fails again: the next wait is twice as long.
    const t1 = at(SETUP_RETRY_FIRST_MS);
    await recordInstall(db, deployment, [], { setupFailed: true, now: t1 });
    const later = (ms: number) => new Date(t1.getTime() + ms);
    expect(await stampedInstall(db, deployment, holds, later(SETUP_RETRY_FIRST_MS))).toEqual([]);
    expect(await stampedInstall(db, deployment, holds, later(2 * SETUP_RETRY_FIRST_MS))).toBeNull();

    // It succeeds: recorded with no wait, answered from the record from then on.
    await recordInstall(db, deployment, []);
    expect(await stampedInstall(db, deployment, holds, later(SETUP_RETRY_MAX_MS * 10))).toEqual([]);
  });

  it("still records nothing when a pack's install failed", async () => {
    await rawSql.run("DELETE FROM core_meta WHERE key = 'shipped_install'");
    await recordInstall(db, deployment, [{ id: "kit", outcome: "failed", error: "boom" }], {
      setupFailed: true,
    });
    expect(await stampedInstall(db, deployment, holds)).toBeNull();
  });
});
