// A release changing a product (stage 81 step 4, ADR 1002): a client's packs are derived from its
// product at every request, and each client's install of them is its own, at its own request,
// costing what today's install costs. gym-a runs the fixture-b product; gym-b has the same packs as
// today's explicit list (`COS_PACKS`, a client added before products). Each statement either
// sends to a client's database is counted by client, through the query path the runner uses.
import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { runnerCallerProps } from "@composable-os/db/client-entries";
import {
  clientSchemaName,
  hyperdriveConnection,
  useHyperdriveConnection,
} from "@composable-os/db/postgres-fleet";
import { clientPacks } from "@composable-os/db/registry";
import { meterSchemas } from "@composable-os/db/testing/database-meter";
import { setUpTwoClients, TWO_CLIENTS } from "@composable-os/db/testing/two-clients";
import { twoClientRegistryDb } from "@composable-os/db/testing/two-clients-db";
import { beforeAll, describe, expect, it } from "vitest";
import Runner from "../src/index.ts";

const { a, b } = TWO_CLIENTS;
const TEST_PROPS_KEY = (env as unknown as { COS_PROPS_KEY: string }).COS_PROPS_KEY;

/** Statements sent to each client's database since the last reset. */
const sent = new Map<string, number>();
type Target = { client: string };
type QueryPath = Record<string, (...args: unknown[]) => Promise<unknown>>;
const real = (env as unknown as { CLIENT_DB_QUERIES: QueryPath }).CLIENT_DB_QUERIES;
const count = (where: Target, queries: unknown[]) =>
  sent.set(where.client, (sent.get(where.client) ?? 0) + queries.length);
// The query path's methods (ClientDbQueries), each counting the statements it carries.
const counted = {
  query: (where: Target, queries: unknown[], id?: string) => {
    count(where, queries);
    return real.query?.(where, queries, id);
  },
  stage: (where: Target, batch: string, index: number, queries: unknown[]) => {
    count(where, queries);
    return real.stage?.(where, batch, index, queries);
  },
  commit: (where: Target, batch: string, before: number, queries: unknown[]) => {
    count(where, queries);
    return real.commit?.(where, batch, before, queries);
  },
  take: (where: Target, id: string, part: number) => real.take?.(where, id, part),
  outcome: (where: Target, id: string) => real.outcome?.(where, id),
};
// A fleet on Postgres sends no statement through the query path: each client's database is its
// schema, reached through HYPERDRIVE. There the statements are counted by the schema each unit
// runs in, through a binding of the test's own whose connection is the meter's.
const hyperdrive =
  (env as { COS_REGISTRY?: string; HYPERDRIVE?: { connectionString: string } }).COS_REGISTRY ===
  "postgres"
    ? (env as unknown as { HYPERDRIVE: { connectionString: string } }).HYPERDRIVE
    : null;
const bySchema = hyperdrive ? meterSchemas(hyperdriveConnection(hyperdrive)) : null;
const meteredHyperdrive = hyperdrive ? { connectionString: hyperdrive.connectionString } : null;
if (bySchema && meteredHyperdrive) useHyperdriveConnection(meteredHyperdrive, bySchema.connection);
const meteredEnv = {
  ...(env as object),
  CLIENT_DB_QUERIES: counted,
  ...(meteredHyperdrive ? { HYPERDRIVE: meteredHyperdrive } : {}),
} as unknown as Env;
/** Each client's schema, for the counts on Postgres. */
const clientOfSchema = new Map(
  Object.values(TWO_CLIENTS).map((c) => [clientSchemaName(c.id), c.id] as const),
);

function entry(): Runner {
  const ctx = createExecutionContext();
  Object.assign(ctx, { props: runnerCallerProps(TEST_PROPS_KEY, "live") });
  return new Runner(ctx, meteredEnv);
}

/** One request's install for `client`, and what it sent to each client's database. */
async function installFor(client: string) {
  sent.clear();
  bySchema?.reset();
  const results = (await entry().callAs(client, "installShipped", [])) as {
    id: string;
    outcome: string;
  }[];
  for (const [schema, n] of bySchema?.sent ?? []) {
    const id = clientOfSchema.get(schema);
    if (id) sent.set(id, (sent.get(id) ?? 0) + n);
  }
  return { results, sent: Object.fromEntries(sent) as Record<string, number> };
}

const productPacks = clientPacks("fixture-b", undefined) ?? [];

beforeAll(async () => {
  await setUpTwoClients(env);
  const registry = twoClientRegistryDb(env);
  await registry.batch([
    registry
      .prepare(
        "INSERT INTO registry_settings (client, name, value) VALUES (?, 'COS_PRODUCT', 'fixture-b')",
      )
      .bind(a.id),
    registry
      .prepare("INSERT INTO registry_settings (client, name, value) VALUES (?, 'COS_PACKS', ?)")
      .bind(b.id, productPacks.join(",")),
  ]);
});

describe("a product's packs, installed per client (stage 81 step 4)", () => {
  it("installs each client's packs at its own request, one install each, as today's list costs", async () => {
    expect(productPacks).toEqual(["deals", "leads", "lifecycle"]);
    const installed = productPacks.map((id) => ({ id, outcome: "installed" }));
    const unchanged = productPacks.map((id) => ({ id, outcome: "unchanged" }));

    // gym-a's request installs gym-a's packs, from its product, and touches no other database.
    const firstA = await installFor(a.id);
    expect(firstA.results).toEqual(installed);
    expect(Object.keys(firstA.sent)).toEqual([a.id]);

    // gym-b's own request installs its own, from today's list: the same work, statement for
    // statement.
    const firstB = await installFor(b.id);
    expect(firstB.results).toEqual(installed);
    expect(Object.keys(firstB.sent)).toEqual([b.id]);
    expect(firstA.sent[a.id]).toBe(firstB.sent[b.id]);

    // Their next requests read the record and install nothing, again alike.
    const nextA = await installFor(a.id);
    const nextB = await installFor(b.id);
    expect(nextA.results).toEqual(unchanged);
    expect(nextB.results).toEqual(unchanged);
    expect(nextA.sent).toEqual({ [a.id]: nextB.sent[b.id] });
    expect(nextA.sent[a.id]).toBeLessThanOrEqual(2);
  });
});
