// The registry's readers on a request's path besides the directory, on a fleet on Postgres (stage 67
// step 10): cos-front's lookup of a web hostname, a workspace transfer's admission, and the level
// a client's schema reports through its handle (`/api/health`). Each reads the `registry` schema
// through HYPERDRIVE when `COS_REGISTRY = "postgres"`, and fails closed on a half-made deployment
// as the directory does.
import { env } from "cloudflare:workers";
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ClientDirectory, type HostBindings } from "../src/client-environment.ts";
import { type FrontEnv, frontFetch, lookUpWebHostname } from "../src/front.ts";
import type { CrmDb } from "../src/handle.ts";
import { CORE_SCHEMA_VERSION, getMigrationLevel } from "../src/migrate.ts";
import { dropSchema } from "../src/postgres.ts";
import {
  clientDatabase,
  createClientSchema,
  dropClientSchema,
  hyperdriveConnection,
  prepareFleetDatabase,
  registryDb,
} from "../src/postgres-fleet.ts";
import { migrateClientSchema } from "../src/postgres-operator.ts";
import type { RegistryStatements } from "../src/registry-statements.ts";
import { type TransferHost, transferClient } from "../src/workspace-transfer.ts";
import { baseline, migrations, read, schemaVersion } from "../testing/postgres-baseline.ts";

const connection = hyperdriveConnection(env.HYPERDRIVE);
const suffix = crypto.getRandomValues(new Uint32Array(1))[0] as number;
/** Test-only names, since this database is shared with other runs. */
const registrySchema = `q${suffix}`;
const prefix = `u${suffix}`;
const options = { registrySchema };
let reg: CrmDb;

const raw = (text: string, parameters: unknown[] = []) => CompiledQuery.raw(text, parameters);

/** A many-client host on Postgres: the binding and the switch, no other registry. */
const host = {
  HYPERDRIVE: env.HYPERDRIVE,
  COS_REGISTRY: "postgres",
  COS_HOST_ENVIRONMENT: "live",
};
const front = { ...host, COS_FLEET_DOMAIN: "fleet.example" } as FrontEnv;

const addClient = (id: string, fields: { environment?: string; status?: string } = {}) =>
  reg.batch([
    raw(
      "INSERT INTO registry_clients (id, environment, status, tier, imported) VALUES ($1, $2, $3, 'standard', $4)",
      [id, fields.environment ?? "live", fields.status ?? "active", id.startsWith("imp-")],
    ),
  ]);
const addHostname = (hostname: string, client: string, surface: string, verified: boolean) =>
  reg.batch([
    raw(
      "INSERT INTO registry_hostnames (hostname, client, surface, verified) VALUES ($1, $2, $3, $4)",
      [hostname, client, surface, verified],
    ),
  ]);

beforeAll(async () => {
  await prepareFleetDatabase(connection, read("registry.sql"), options);
  reg = registryDb(connection, registrySchema);
  await addClient("gym-a");
  await addClient("gym-p", { status: "paused" });
  await addClient("gym-s", { environment: "staging" });
  await addClient("gym-m", { status: "moving" });
  await addClient("imp-new", { status: "paused" });
  await addClient("imp-old", { status: "paused" });
  await addClient("imp-idle", { status: "paused" });
  await reg.batch([
    raw("UPDATE registry_clients SET first_served_at = now() WHERE id = 'imp-old'"),
    raw(
      "INSERT INTO registry_operations (id, kind, client, state) VALUES ('op-imp-new', 'import', 'imp-new', '{}'), ('op-imp-old', 'import', 'imp-old', '{}')",
    ),
  ]);
  await addHostname("www.gym-a.example", "gym-a", "web", true);
  // A staff and a desk hostname on the client's own domain (stage 67 step 13): cos-app's, never
  // cos-front's.
  await addHostname("staff.gym-a.example", "gym-a", "staff", true);
  await addHostname("desk.gym-a.example", "gym-a", "desk", true);
  await addHostname("new.gym-a.example", "gym-a", "web", false);
  await addHostname("www.gym-p.example", "gym-p", "web", true);
  await addHostname("www.gym-s.example", "gym-s", "web", true);
}, 60_000);

afterAll(async () => {
  await dropClientSchema(connection, "gym-a", { prefix });
  await dropSchema(connection, registrySchema);
});

describe("cos-front's lookup on Postgres", () => {
  it("finds the client of a verified web hostname of this environment", async () => {
    expect(await lookUpWebHostname(front, "WWW.Gym-A.example", options)).toEqual({
      client: { id: "gym-a", environment: "live", hostname: "www.gym-a.example" },
    });
  });

  it("refuses an unverified, another surface's, another environment's or an unknown hostname", async () => {
    for (const hostname of [
      "new.gym-a.example",
      "staff.gym-a.example",
      "desk.gym-a.example",
      "www.gym-s.example",
      "nobody.example",
    ]) {
      expect(await lookUpWebHostname(front, hostname, options)).toEqual({ refused: "unknown" });
    }
  });

  it("answers a paused client as unavailable", async () => {
    expect(await lookUpWebHostname(front, "www.gym-p.example", options)).toEqual({
      refused: "unavailable",
    });
  });

  it("fails closed on a half-made deployment: being updated, nothing about it", async () => {
    const noBinding = { ...front, HYPERDRIVE: undefined } as FrontEnv;
    await expect(lookUpWebHostname(noBinding, "www.gym-a.example", options)).rejects.toThrow(
      /HYPERDRIVE/,
    );
    const both = { ...front, REGISTRY: {} as RegistryStatements } as FrontEnv;
    const response = await frontFetch(new Request("https://www.gym-a.example/"), both);
    expect(response.status).toBe(503);
  });
});

describe("a workspace transfer's admission on Postgres", () => {
  const transfer = (client: string, direction: "export" | "import", on: TransferHost = host) =>
    transferClient(on, client, direction, options);

  it("admits an export of a moving client, and nothing of another environment or status", async () => {
    expect(await transfer("gym-m", "export")).toMatchObject({ ok: true, client: { id: "gym-m" } });
    expect(await transfer("gym-a", "export")).toMatchObject({ ok: false });
    expect(await transfer("gym-s", "export")).toMatchObject({
      ok: false,
      why: "no client gym-s on this deployment",
    });
    expect(await transfer("gym-z", "export")).toMatchObject({ ok: false });
  });

  it("admits an import only into an imported, never-served client with its import running", async () => {
    expect(await transfer("imp-new", "import")).toMatchObject({
      ok: true,
      client: { id: "imp-new", imported: true },
    });
    expect(await transfer("imp-old", "import")).toMatchObject({
      ok: false,
      why: "imp-old has been served: nothing is imported into it",
    });
    expect(await transfer("imp-idle", "import")).toMatchObject({
      ok: false,
      why: "imp-idle has no import running: nothing is imported into it",
    });
    expect(await transfer("gym-p", "import")).toMatchObject({
      ok: false,
      why: "gym-p was not added as imported: nothing is imported into it",
    });
  });

  it("fails closed on a half-made deployment", async () => {
    await expect(
      transfer("gym-m", "export", { ...host, HYPERDRIVE: undefined } as TransferHost),
    ).rejects.toThrow(/HYPERDRIVE/);
    expect(await transfer("gym-m", "export", {})).toMatchObject({
      ok: false,
      why: "a transfer is a many-client host's only",
    });
  });
});

describe("a client's level through its handle", () => {
  it("is its schema's version, made from the baseline and recorded as it (step 11)", async () => {
    await createClientSchema(connection, "gym-a", baseline(), { prefix });
    const client = clientDatabase(connection, "gym-a", { prefix });
    const all = migrations();
    expect(await getMigrationLevel(client)).toMatchObject({
      latest: `${baseline().version}_baseline.sql`,
      applied: 1,
      schemaVersion: baseline().version,
      expectedSchemaVersion: schemaVersion(),
      upToDate: all.length === 0,
    });
    // Then the migrations after the baseline, as `cos client add` applies them.
    const report = await migrateClientSchema(client, all, { expected: schemaVersion() });
    expect(report.failed).toBeFalsy();
    expect(await getMigrationLevel(client)).toMatchObject({
      latest: all.at(-1)?.name ?? `${baseline().version}_baseline.sql`,
      applied: 1 + all.length,
      schemaVersion: schemaVersion(),
      expectedSchemaVersion: schemaVersion(),
      upToDate: true,
    });
  }, 180_000);

  it("is the version the directory expects of a client on Postgres", () => {
    expect(CORE_SCHEMA_VERSION).toBe(schemaVersion());
    const directory = new ClientDirectory(host as unknown as HostBindings, { registrySchema });
    expect(directory.codeSchemaVersion).toBe(schemaVersion());
  });
});
