// A many-client host's check of each client's packs (issue #558): `installShipped`, called as
// cos-app calls it (`callAs`), installs a client's packs once, records it in that client's own
// database, and then answers from the record; the record names its client, so another client's
// (or a copy of it in another client's database) never matches.
import { createExecutionContext } from "cloudflare:test";
import { runnerCallerProps } from "@composable-os/db/client-entries";
import { environmentFor } from "@composable-os/db/client-environment";
import { env } from "@composable-os/db/testing/env";
import { setUpTwoClients, TWO_CLIENTS } from "@composable-os/db/testing/two-clients";
import { asD1, twoClientRegistryDb } from "@composable-os/db/testing/two-clients-db";
import { beforeAll, describe, expect, it } from "vitest";
import { SHIPPED_STAMP_KEY } from "../src/extensions/shipped-stamp.ts";
import Runner from "../src/runner.ts";

const { a, b } = TWO_CLIENTS;
const PACKS = ["deals", "jobs", "leads"];
const outcomes = (results: { id: string; outcome: string }[]) =>
  Object.fromEntries(results.map((r) => [r.id, r.outcome]));
const every = (outcome: string) => Object.fromEntries(PACKS.map((id) => [id, outcome]));
const TEST_PROPS_KEY = (env as unknown as { COS_PROPS_KEY: string }).COS_PROPS_KEY;

function entry(): Runner {
  const ctx = createExecutionContext();
  Object.assign(ctx, { props: runnerCallerProps(TEST_PROPS_KEY, "live") });
  return new Runner(ctx, env as unknown as Env);
}

const installShipped = (client: string) =>
  entry().callAs(client, "installShipped", []) as Promise<{ id: string; outcome: string }[]>;

async function record(client: string): Promise<{ list: string } | null> {
  const found = await environmentFor(env as unknown as Env, client);
  if (!found.served) throw new Error(`${client} is not served`);
  const row = await asD1(found.env.DB)
    .prepare("SELECT value FROM core_meta WHERE key = ?")
    .bind(SHIPPED_STAMP_KEY)
    .first<{ value: string }>();
  return row ? (JSON.parse(row.value) as { list: string }) : null;
}

beforeAll(async () => {
  await setUpTwoClients(env);
  // Both have the same packs (`cos client add … --setting COS_PACKS=…`): the same list, so only
  // the client tells their records apart (review of #559, S2). Deals, Jobs and Leads are there for
  // the fixture's setup (stage 91), which makes records of theirs (Leads needs Deals).
  for (const id of [a.id, b.id]) {
    await twoClientRegistryDb(env)
      .prepare("INSERT INTO registry_settings (client, name, value) VALUES (?, 'COS_PACKS', ?)")
      .bind(id, PACKS.join(","))
      .run();
  }
});

/** The client's product setup ledger: key and state. */
async function ledger(client: string): Promise<{ product: string; key: string; state: string }[]> {
  const found = await environmentFor(env as unknown as Env, client);
  if (!found.served) throw new Error(`${client} is not served`);
  const { results } = await asD1(found.env.DB)
    .prepare("SELECT product, key, state FROM core_product_setup ORDER BY product, key")
    .all<{ product: string; key: string; state: string }>();
  return results;
}

describe("each client's record of its shipped install", () => {
  it("installs a client's packs once, then answers from its own record", async () => {
    expect(outcomes(await installShipped(a.id))).toEqual(every("installed"));
    expect(outcomes(await installShipped(a.id))).toEqual(every("unchanged"));
    expect(outcomes(await installShipped(b.id))).toEqual(every("installed"));
    const [ofA, ofB] = [await record(a.id), await record(b.id)];
    expect(ofA).not.toBeNull();
    expect(ofB).not.toBeNull();
    // The same packs, the same release: each record still names its own client, so one copied
    // into the other's database would not match.
    expect(ofA?.list).not.toBe(ofB?.list);
  });

  it("runs each client's product's setup in the same install (stage 91), in its own ledger", async () => {
    // Each was new on its product (nothing installed before its first install): the fixture's
    // setup applied in full, fixture-b has none, and the first clean run settled each as running, so a
    // later release's new entry reaches it only as an upgrade. Each client's ledger is its own.
    const [ofA, ofB] = [await ledger(a.id), await ledger(b.id)];
    expect(ofA).toEqual([
      { product: "fixture", key: "$start", state: "running" },
      ...[
        "core:assistant",
        "jobs:projects-renamed",
        "jobs:settings",
        "leads:source:site-board",
        "pipeline:small",
        "stage:small:booked",
        "stage:small:done",
        "stage:trades:inspection",
      ].map((key) => ({ product: "fixture", key, state: "applied" })),
    ]);
    expect(ofB).toEqual([{ product: "fixture-b", key: "$start", state: "running" }]);
  });
});
