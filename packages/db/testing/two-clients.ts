// The two-client suites' deployment (stage 66 step 4, ADR 0615): one host, a registry and every
// client's database, as a many-client host has them. apps/app and apps/runner run their
// `test-two-clients/` suites on it (vitest.two-client.config.ts). The registry rows stand in for
// the operator's `cos client add` (step 7).
import type { PostgresConnection } from "../src/postgres.ts";

declare module "vitest" {
  interface ProvidedContext {
    /** The two-client run's template database (two-clients-postgres-setup.ts, ADR 1190). */
    cosTwoClientTemplate: string;
    /** The server's own database, where the run's database is dropped and copied from. */
    cosPostgresServerDatabase: string;
  }
}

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

let ready: Promise<void> | undefined;

/**
 * The registry and the clients' databases on a fleet on Postgres, made once per test file's
 * isolate: the run's own database (vitest.ts `twoClientRegistry`) made again as a copy of the
 * run's template (two-clients-postgres-setup.ts, ADR 1190), which holds the `registry` schema and
 * a schema per client, built once for the run. Every file starts from the same deployment.
 */
export function setUpTwoClients(env: object): Promise<void> {
  ready ??= copyTemplate(env as { HYPERDRIVE: Hyperdrive });
  return ready;
}

/** SQLSTATE for a database another session is in. */
const IN_USE = "55006";

/**
 * Drops the run's database and makes it again as a copy of the template. It keeps its name, so
 * each client schema's query reader (a role of the server's, named from the database and the
 * schema, query-reader.ts) is the one the template's schema was made with.
 */
async function copyTemplate(env: { HYPERDRIVE: Hyperdrive }): Promise<void> {
  const [{ inject }, { default: pg }] = await Promise.all([import("vitest"), import("pg")]);
  const template = inject("cosTwoClientTemplate");
  const url = new URL(env.HYPERDRIVE.connectionString);
  const name = decodeURIComponent(url.pathname.slice(1));
  url.pathname = `/${inject("cosPostgresServerDatabase")}`;
  const client = new pg.Client({ connectionString: url.toString() });
  client.on("error", () => {});
  await client.connect();
  try {
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    for (let attempt = 1; ; attempt += 1) {
      try {
        await client.query(`CREATE DATABASE "${name}" TEMPLATE "${template}" STRATEGY FILE_COPY`);
        return;
      } catch (error) {
        if ((error as { code?: string }).code !== IN_USE || attempt >= 20) throw error;
        await new Promise((resolve) => setTimeout(resolve, 100 + Math.random() * 200));
      }
    }
  } finally {
    await client.end().catch(() => {});
  }
}

/** The clients that have a database (`behind` has none: the operator never made it). */
const WITH_DATABASES = [TWO_CLIENTS.a, TWO_CLIENTS.b, TWO_CLIENTS.paused, TWO_CLIENTS.moving];

/**
 * The same deployment on Postgres, built once for the run in its template (in Node,
 * two-clients-postgres-setup.ts): the registry made from registry.sql and written in Postgres's
 * forms, and each client's schema made from the baseline as `cos client add` makes it
 * (createClientSchema), then brought up to date with the migrations after it as a release brings
 * it (migrateClientSchema, stage 68 step 4 on), its version the highest of them.
 */
export async function buildTwoClients(connection: PostgresConnection): Promise<void> {
  const [fleet, operator, { createPostgresCrmDb }, { migrationNumber }, base, { CompiledQuery }] =
    await Promise.all([
      import("../src/postgres-fleet.ts"),
      import("../src/postgres-operator.ts"),
      import("../src/postgres.ts"),
      import("../src/postgres-migrations.ts"),
      import("./postgres-baseline.ts"),
      import("kysely"),
    ]);
  const { baseline, read, migrationFiles } = base;
  const raw = (text: string, parameters: unknown[] = []) => CompiledQuery.raw(text, parameters);
  await fleet.prepareFleetDatabase(connection, read("registry.sql"));
  const migrations = migrationFiles().map((m) => ({ name: m.name, queries: m.statements }));
  const version = Math.max(
    baseline().version,
    ...migrations.map((migration) => migrationNumber(migration.name)),
  );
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
  for (const c of WITH_DATABASES) {
    const schema = await fleet.createClientSchema(connection, c.id, baseline());
    if (migrations.length === 0) continue;
    const db = createPostgresCrmDb({ connection, schema });
    const report = await operator.migrateClientSchema(db, migrations, { expected: version });
    if (report.failed) {
      throw new Error(`${c.id}: migration ${report.failed.name} failed: ${report.failed.error}`);
    }
  }
}
