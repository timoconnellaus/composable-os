// The two-client suites' deployment (stage 66 step 4, ADR 0615): one host, a registry and every
// client's database, as a many-client host has them. apps/app and apps/runner run their
// `test-two-clients/` suites on it (vitest.two-client.config.ts). The registry rows stand in for
// the operator's `cos client add` (step 7).
import type { ClientDb } from "../src/client-db.ts";
import { applyMigrations, CORE_SCHEMA_VERSION, type Migration } from "../src/migrate.ts";
import { REGISTRY_MIGRATIONS_TABLE } from "../src/registry.ts";

/** The clients of the suites' host, with each one's staff hostname. */
export const TWO_CLIENTS = {
  /** Served. */
  a: { id: "gym-a", hostname: "gym-a.test", generation: "a1".repeat(16) },
  b: { id: "gym-b", hostname: "gym-b.test", generation: "b2".repeat(16) },
  /** Known, not served: paused, moving, and one whose schema the operator never recorded. */
  paused: { id: "gym-paused", hostname: "gym-paused.test", generation: "c3".repeat(16) },
  moving: { id: "gym-moving", hostname: "gym-moving.test", generation: "d4".repeat(16) },
  behind: { id: "gym-behind", hostname: "gym-behind.test", generation: "e5".repeat(16) },
} as const;

/**
 * The trigger of registry migration 0793 that keeps a client's secret generation the registry's
 * own. The suites' clients are added with known generations (so their web apps' props, set in the
 * vitest config, can carry the host's proof of them): the stand-in reads the trigger as the
 * migration made it, drops it for its inserts and puts the same text back. No deployment's
 * registry is written so.
 */
const GENERATION_TRIGGER = "registry_clients_secret_generation_ours";

/**
 * Hostnames that are not a client's staff address: an unverified one and gym-a's web hostname
 * (cos-front's, never the app's), which reach no client in cos-app, and gym-a's desk hostname,
 * which cos-app serves as gym-a's desk only (stage 66 step 8).
 */
export const NOT_STAFF_HOSTNAMES = {
  unverified: "pending.gym-b.test",
  web: "shop.gym-a.test",
  desk: "desk.gym-a.test",
} as const;

/** The served clients' builder preview hostnames (stage 87 step 2). */
export const PREVIEW_HOSTNAMES = {
  a: "preview.gym-a.test",
  b: "preview.gym-b.test",
} as const;

/** gym-a's `API_ALLOWED_ORIGINS`: its own screens' address (stage 75). gym-b lists none. */
export const TWO_CLIENT_SCREENS_ORIGIN = "https://screens.gym-a.test";

/** The served clients' sender domains: each verified one is its client's alone. */
export const SENDER_DOMAINS = [
  { domain: "mail.gym-a.test", client: TWO_CLIENTS.a.id, verified: true },
  { domain: "mail.gym-b.test", client: TWO_CLIENTS.b.id, verified: true },
  { domain: "news.gym-b.test", client: TWO_CLIENTS.b.id, verified: false },
] as const;

/** Each served client's own name (`COS_CLIENT_NAME`, stage 66 step 9). */
export const TWO_CLIENT_LABELS = { a: "Gym A Studio", b: "Gym B Club" } as const;

/**
 * Each served client's own preset (`COS_PRESET`, stage 79 step 4): two kinds of business, as two
 * clients not yet given a product (stage 81 step 5 moves them) read it. The fixture and its variant
 * fixture-b (stage 92 Part D), which the suites' catalogue holds (products/test/catalogue.ts).
 */
export const TWO_CLIENT_PRESETS = { a: "fixture", b: "fixture-b" } as const;

/**
 * gym-a's named first admin and its setup link's token (`COS_FIRST_ADMIN`, stage 66 step 9), as
 * `cos client add --admin` writes it, expiring well after the suites run. gym-b names none.
 */
export const TWO_CLIENT_FIRST_ADMIN = {
  client: TWO_CLIENTS.a.id,
  email: "owner@gym-a.test",
  token: "gym-a-first-admin-setup-token-0123456789abcdef",
} as const;

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface TwoClientBindings {
  REGISTRY: D1Database;
  /** The operator's raw namespace (testing/vitest.ts, `addClientDbService`): step 7's stand-in. */
  OPERATOR_CLIENT_DB: DurableObjectNamespace<ClientDb>;
  TEST_MIGRATIONS: Migration[];
  REGISTRY_MIGRATIONS: Migration[];
}

let ready: Promise<void> | undefined;

/**
 * The registry and the clients' databases, made once per test file's isolate: on D1 (the
 * REGISTRY binding and cos-client-db), or on a fleet on Postgres (`COS_REGISTRY = "postgres"`,
 * stage 67 step 10) the `registry` schema and a schema per client in the run's own database
 * (vitest.ts `twoClientRegistry`), made again for each file.
 */
export function setUpTwoClients(env: object): Promise<void> {
  ready ??= onPostgresFleet(env)
    ? setUpPostgres(env as { HYPERDRIVE: Hyperdrive })
    : setUp(env as TwoClientBindings);
  return ready;
}

/**
 * Whether the suite's host is a fleet on Postgres (`COS_REGISTRY`; registry-kind.ts checks the rest
 * where the host reads it). Read here without that module, which loads the Postgres handle: the
 * vitest configs load this file in Node for its names.
 */
const onPostgresFleet = (env: object) =>
  (env as { COS_REGISTRY?: string }).COS_REGISTRY === "postgres";

/** The clients that have a database (`behind` has none: the operator never made it). */
const WITH_DATABASES = [TWO_CLIENTS.a, TWO_CLIENTS.b, TWO_CLIENTS.paused, TWO_CLIENTS.moving];

/**
 * The same deployment on Postgres: the registry made from registry.sql and written in Postgres's
 * forms, and each client's schema made from the baseline as `cos client add` makes it
 * (createClientSchema), its version the baseline's. Every file starts from none of them.
 */
async function setUpPostgres(env: { HYPERDRIVE: Hyperdrive }): Promise<void> {
  const [fleet, { dropSchema }, { baseline, read }, { CompiledQuery }] = await Promise.all([
    import("../src/postgres-fleet.ts"),
    import("../src/postgres.ts"),
    import("./postgres-baseline.ts"),
    import("kysely"),
  ]);
  const raw = (text: string, parameters: unknown[] = []) => CompiledQuery.raw(text, parameters);
  const connection = fleet.hyperdriveConnection(env.HYPERDRIVE);
  for (const c of WITH_DATABASES) await fleet.dropClientSchema(connection, c.id);
  await dropSchema(connection, fleet.REGISTRY_SCHEMA);
  await fleet.prepareFleetDatabase(connection, read("registry.sql"));
  const version = baseline().version;
  const { a, b, paused, moving, behind } = TWO_CLIENTS;
  // The registry writes a client's generation itself (registry.sql: secret_generation_ours and
  // filled); the suites' clients have known ones, so the stand-in turns the two off for its
  // inserts and back on, in the one transaction. No deployment's registry is written so.
  const client = (c: { id: string; generation: string }, status: string, schema: number | null) =>
    raw(
      "INSERT INTO registry_clients (id, environment, status, tier, schema_version, secret_generation) VALUES ($1, 'live', $2, 'standard', $3, $4)",
      [c.id, status, schema, c.generation],
    );
  const hostname = (name: string, id: string, surface: string, verified = true) =>
    raw(
      "INSERT INTO registry_hostnames (hostname, client, surface, verified) VALUES ($1, $2, $3, $4)",
      [name, id, surface, verified],
    );
  const setting = (id: string, name: string, value: string) =>
    raw("INSERT INTO registry_settings (client, name, value) VALUES ($1, $2, $3)", [
      id,
      name,
      value,
    ]);
  const generated = ["registry_clients_12_secret_generation_ours", "registry_clients_90_filled"];
  await fleet.registryDb(connection).batch([
    ...generated.map((name) => raw(`ALTER TABLE registry_clients DISABLE TRIGGER ${name}`)),
    client(a, "active", version),
    client(b, "active", version),
    client(paused, "paused", version),
    client(moving, "moving", version),
    client(behind, "active", null),
    ...generated.map((name) => raw(`ALTER TABLE registry_clients ENABLE TRIGGER ${name}`)),
    ...[a, b, paused, moving, behind].map((c) => hostname(c.hostname, c.id, "staff")),
    hostname(NOT_STAFF_HOSTNAMES.unverified, b.id, "staff", false),
    hostname(NOT_STAFF_HOSTNAMES.web, a.id, "web"),
    hostname(NOT_STAFF_HOSTNAMES.desk, a.id, "desk"),
    hostname(PREVIEW_HOSTNAMES.a, a.id, "preview"),
    hostname(PREVIEW_HOSTNAMES.b, b.id, "preview"),
    ...SENDER_DOMAINS.map(({ domain, client: id, verified }) =>
      raw(
        "INSERT INTO registry_sender_domains (domain, client, verified, verified_at) VALUES ($1, $2, $3, $4)",
        [domain, id, verified, verified ? "2026-11-27T00:00:00Z" : null],
      ),
    ),
    setting(a.id, "API_ALLOWED_ORIGINS", TWO_CLIENT_SCREENS_ORIGIN),
    ...[a.id, b.id].map((id) => setting(id, "AUTH_ALLOW_SIGNUP", "true")),
    setting(a.id, "COS_CLIENT_NAME", TWO_CLIENT_LABELS.a),
    setting(b.id, "COS_CLIENT_NAME", TWO_CLIENT_LABELS.b),
    setting(a.id, "COS_PRESET", TWO_CLIENT_PRESETS.a),
    setting(b.id, "COS_PRESET", TWO_CLIENT_PRESETS.b),
    setting(
      TWO_CLIENT_FIRST_ADMIN.client,
      "COS_FIRST_ADMIN",
      JSON.stringify({
        email: TWO_CLIENT_FIRST_ADMIN.email,
        sha256: await sha256Hex(TWO_CLIENT_FIRST_ADMIN.token),
        expires: "2100-01-01T00:00:00.000Z",
      }),
    ),
  ]);
  // As the operator's `cos client add` makes each (stage 67 step 11), one at a time: a schema's
  // whole baseline is one transaction, and the lock table is the server's.
  for (const c of WITH_DATABASES) await fleet.createClientSchema(connection, c.id, baseline());
}

async function setUp(env: TwoClientBindings): Promise<void> {
  const { REGISTRY: registry } = env;
  await applyMigrations(registry, env.REGISTRY_MIGRATIONS, { table: REGISTRY_MIGRATIONS_TABLE });
  await registry.prepare("DELETE FROM registry_clients").run();
  await registry.prepare("DELETE FROM registry_removed_clients").run();
  const client = (c: { id: string; generation: string }, status: string, schema: number | null) =>
    registry
      .prepare(
        "INSERT INTO registry_clients (id, environment, status, tier, repository, location_hint, schema_version, secret_generation) VALUES (?, 'live', ?, 'standard', NULL, NULL, ?, ?)",
      )
      .bind(c.id, status, schema, c.generation);
  const hostname = (name: string, id: string, surface: string, verified = 1) =>
    registry
      .prepare(
        "INSERT INTO registry_hostnames (hostname, client, surface, verified) VALUES (?, ?, ?, ?)",
      )
      .bind(name, id, surface, verified);
  const { a, b, paused, moving, behind } = TWO_CLIENTS;
  const trigger = await registry
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = ?")
    .bind(GENERATION_TRIGGER)
    .first<{ sql: string }>();
  if (!trigger) throw new Error(`no ${GENERATION_TRIGGER} trigger: migration 0793 changed`);
  await registry.batch([
    registry.prepare(`DROP TRIGGER ${GENERATION_TRIGGER}`),
    client(a, "active", CORE_SCHEMA_VERSION),
    client(b, "active", CORE_SCHEMA_VERSION),
    client(paused, "paused", CORE_SCHEMA_VERSION),
    client(moving, "moving", CORE_SCHEMA_VERSION),
    client(behind, "active", null),
    registry.prepare(trigger.sql),
    ...[a, b, paused, moving, behind].map((c) => hostname(c.hostname, c.id, "staff")),
    hostname(NOT_STAFF_HOSTNAMES.unverified, b.id, "staff", 0),
    hostname(NOT_STAFF_HOSTNAMES.web, a.id, "web"),
    hostname(NOT_STAFF_HOSTNAMES.desk, a.id, "desk"),
    // Each served client's builder preview (stage 87 step 2, registry migration 1736).
    hostname(PREVIEW_HOSTNAMES.a, a.id, "preview"),
    hostname(PREVIEW_HOSTNAMES.b, b.id, "preview"),
    // Each served client's own sender domains (registry migration 0796; ADR 0616, "Email sending
    // per client"): gym-a's verified, gym-b's verified and one of gym-b's not yet.
    ...SENDER_DOMAINS.map(({ domain, client, verified }) =>
      registry
        .prepare(
          "INSERT INTO registry_sender_domains (domain, client, verified, verified_at) VALUES (?, ?, ?, ?)",
        )
        .bind(domain, client, verified ? 1 : 0, verified ? "2026-11-27T00:00:00Z" : null),
    ),
    // gym-a's own screens' address may call its API (`API_ALLOWED_ORIGINS`); gym-b lists none.
    registry
      .prepare(
        "INSERT INTO registry_settings (client, name, value) VALUES (?, 'API_ALLOWED_ORIGINS', ?)",
      )
      .bind(a.id, TWO_CLIENT_SCREENS_ORIGIN),
    // Staff may sign up at each served client, so the suites can sign one in by password.
    ...[a.id, b.id].map((id) =>
      registry
        .prepare(
          "INSERT INTO registry_settings (client, name, value) VALUES (?, 'AUTH_ALLOW_SIGNUP', 'true')",
        )
        .bind(id),
    ),
    // Each served client's own label, and gym-a's named first admin (stage 66 step 9).
    ...(
      [
        [a.id, TWO_CLIENT_LABELS.a],
        [b.id, TWO_CLIENT_LABELS.b],
      ] as const
    ).map(([id, label]) =>
      registry
        .prepare(
          "INSERT INTO registry_settings (client, name, value) VALUES (?, 'COS_CLIENT_NAME', ?)",
        )
        .bind(id, label),
    ),
    // Each served client's own preset (stage 79 step 4).
    ...(
      [
        [a.id, TWO_CLIENT_PRESETS.a],
        [b.id, TWO_CLIENT_PRESETS.b],
      ] as const
    ).map(([id, preset]) =>
      registry
        .prepare("INSERT INTO registry_settings (client, name, value) VALUES (?, 'COS_PRESET', ?)")
        .bind(id, preset),
    ),
    registry
      .prepare(
        "INSERT INTO registry_settings (client, name, value) VALUES (?, 'COS_FIRST_ADMIN', ?)",
      )
      .bind(
        TWO_CLIENT_FIRST_ADMIN.client,
        JSON.stringify({
          email: TWO_CLIENT_FIRST_ADMIN.email,
          sha256: await sha256Hex(TWO_CLIENT_FIRST_ADMIN.token),
          expires: "2100-01-01T00:00:00.000Z",
        }),
      ),
  ]);
  for (const id of [a.id, b.id, paused.id, moving.id]) {
    // As the operator's `cos client add` will (step 7): the raw namespace, which the host's
    // Workers never bind.
    const operator = env.OPERATOR_CLIENT_DB;
    await operator.get(operator.idFromName(id)).migrate(env.TEST_MIGRATIONS);
  }
}
