// A fleet on Postgres (stage 67 step 10; acceptance criterion 6 through the client's environment):
// the registry is a schema, every client a schema made from the baseline, and the directory hands
// each entry its client's handle over one shared Hyperdrive binding, the schema's path set by the
// handle per unit and by nothing else. Two clients never see each other's rows under interleaved
// concurrent requests; a client the registry does not have, or does not serve, gets nothing; a
// client's schema is made and dropped all or nothing, under a name from the registry's rule.

import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  isDraftScope,
  previewCopyOf,
  recordWouldHaveSent,
  wouldHaveSent,
} from "../src/client-draft.ts";
import { ClientDirectory, environmentFor, hostMode } from "../src/client-environment.ts";
import { clientOf, type HostBindings } from "../src/client-environment-build.ts";
import type { CrmDb } from "../src/handle.ts";
import { dropSchema } from "../src/postgres.ts";
import { draftSchemaName, dropDraftSchema } from "../src/postgres-draft.ts";
import {
  clientSchemaName,
  createClientSchema,
  dropClientSchema,
  hyperdriveConnection,
  prepareFleetDatabase,
  registryDb,
} from "../src/postgres-fleet.ts";
import { env } from "../testing/env.ts";
import { baseline, read } from "../testing/postgres-baseline.ts";

/** A served client's database: the handle its environment holds. */
const dbOf = (served: HostBindings): CrmDb => {
  if (!served.DB) throw new Error("a served environment holds its database");
  return served.DB;
};

/** The one connection source over the test Worker's Hyperdrive binding: the directory's too. */
const connection = hyperdriveConnection(env.HYPERDRIVE);
const suffix = crypto.getRandomValues(new Uint32Array(1))[0] as number;
/** Test-only names, since this database is shared with other runs: `r<n>` and `t<n>_<client>`. */
const registrySchema = `r${suffix}`;
const prefix = `t${suffix}`;
const version = baseline().version;
let reg: CrmDb;

const raw = (text: string, parameters: unknown[] = []) => CompiledQuery.raw(text, parameters);
const rows = async <R>(db: CrmDb, text: string, parameters: unknown[] = []) =>
  (await db.query.executeQuery<R>(raw(text, parameters))).rows;
const schemaExists = async (name: string) =>
  (
    await rows<{ found: boolean }>(
      reg,
      "SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = $1) AS found",
      [name],
    )
  )[0]?.found === true;

/** A many-client host on Postgres: the binding, the switch and its environment. */
const host = {
  HYPERDRIVE: env.HYPERDRIVE,
  COS_REGISTRY: "postgres",
  COS_HOST_ENVIRONMENT: "live",
} as unknown as HostBindings;
const directory = () =>
  new ClientDirectory(host, {
    registrySchema,
    schemaPrefix: prefix,
    draftSchemaPrefix: `${prefix}d`,
    codeSchemaVersion: version,
    refreshMs: 0,
  });

const addClient = (id: string, status = "active", schemaVersion: number | null = version) =>
  reg.batch([
    raw(
      "INSERT INTO registry_clients (id, environment, status, tier, schema_version) VALUES ($1, 'live', $2, 'standard', $3)",
      [id, status, schemaVersion],
    ),
  ]);

beforeAll(async () => {
  await prepareFleetDatabase(connection, read("registry.sql"), { registrySchema });
  reg = registryDb(connection, registrySchema);
  for (const id of ["gym-a", "gym-b"]) {
    await addClient(id);
    await reg.batch([
      raw(
        "INSERT INTO registry_hostnames (hostname, client, surface, verified) VALUES ($1, $2, 'staff', true)",
        [`${id}.fleet.example`, id],
      ),
    ]);
    await createClientSchema(connection, id, baseline(), { prefix });
  }
  await addClient("gym-paused", "paused");
  await addClient("gym-moving", "moving");
  await addClient("gym-behind", "active", version - 1);
}, 180_000);

afterAll(async () => {
  for (const id of ["gym-a", "gym-b", "gym-e"]) await dropClientSchema(connection, id, { prefix });
  await dropDraftSchema(connection, "gym-a", { draftPrefix: `${prefix}d` });
  await dropSchema(connection, registrySchema);
});

describe("the client's environment on Postgres", () => {
  it("is a many-client host by configuration, and refuses a half-made one", () => {
    expect(hostMode(host)).toBe("many");
    expect(() => hostMode({ COS_REGISTRY: "postgres" })).toThrow(/HYPERDRIVE/);
    expect(hostMode({ HYPERDRIVE: env.HYPERDRIVE })).toBe("single");
    expect(() => hostMode({ ...host, COS_REGISTRY: "d1" })).toThrow(/COS_REGISTRY/);
    // Asked at a Worker's load, where the runtime refuses Hyperdrive's connection string: the
    // binding is looked for, its connection never read.
    const atLoad = {
      get connectionString(): string {
        throw new Error("read at load");
      },
    };
    expect(hostMode({ COS_REGISTRY: "postgres", HYPERDRIVE: atLoad })).toBe("many");
  });

  it("hands a served client its own schema's handle, and nothing of the host's database", async () => {
    const admission = await directory().environmentFor("gym-a");
    if (!admission.served) throw new Error(`gym-a refused: ${admission.refused}`);
    const own = admission.env as unknown as Record<string, unknown>;
    expect(own.COS_CLIENT_ID).toBe("gym-a");
    expect(own.HYPERDRIVE).toBeUndefined();
    expect(own.COS_REGISTRY).toBeUndefined();
    expect(Object.isFrozen(own.DB)).toBe(true);
    const db = dbOf(admission.env);
    expect(db).toBe(admission.env.DB);
    const [meta] = await rows<{ value: string }>(
      db,
      "SELECT value FROM core_meta WHERE key = 'schema_version'",
    );
    expect(meta?.value).toBe(String(version));
    // Its path is its schema and the extensions', set by the handle for the unit.
    const [path] = await rows<{ path: string }>(
      db,
      "SELECT current_setting('search_path') AS path",
    );
    expect(path?.path).toBe(`"${clientSchemaName("gym-a", prefix)}", extensions`);
  });

  it("gives a served client its preview copy: a schema beside its own, and the draft scope over it", async () => {
    const admission = await directory().environmentFor("gym-a");
    if (!admission.served) throw new Error(`gym-a refused: ${admission.refused}`);
    const copy = previewCopyOf(admission.env);
    if (!copy) throw new Error("gym-a has no preview copy");
    const live = dbOf(admission.env);
    await live.batch([raw("INSERT INTO core_meta (key, value) VALUES ('copy-test', 'live')")]);
    const filled = await copy.fill();
    expect(filled).toMatchObject({ method: "schema", bookmark: null, parts: 1 });
    const draftSchema = draftSchemaName("gym-a", `${prefix}d`);
    expect(await schemaExists(draftSchema)).toBe(true);
    const draft = copy.environment<HostBindings>();
    expect(isDraftScope(draft)).toBe(true);
    expect(clientOf(draft)).toBe("gym-a");
    const db = dbOf(draft);
    const [path] = await rows<{ path: string }>(
      db,
      "SELECT current_setting('search_path') AS path",
    );
    expect(path?.path).toBe(`"${draftSchema}", extensions`);
    await db.batch([raw("UPDATE core_meta SET value = 'copy' WHERE key = 'copy-test'")]);
    const value = async (handle: CrmDb) =>
      (
        await rows<{ value: string }>(handle, "SELECT value FROM core_meta WHERE key = 'copy-test'")
      )[0]?.value;
    expect(await value(db)).toBe("copy");
    expect(await value(live)).toBe("live");
    // Nothing sends from a draft: a refused call is recorded in the copy, not live.
    await recordWouldHaveSent(draft.DB as CrmDb, {
      target: "T",
      method: "send",
      words: "would have sent: send",
    });
    expect((await wouldHaveSent(draft.DB as CrmDb)).map((r) => r.words)).toEqual([
      "would have sent: send",
    ]);
    expect(await wouldHaveSent(live)).toEqual([]);
    expect(await copy.restore("any")).toBe(false);
    await copy.discard();
    expect(await schemaExists(draftSchema)).toBe(false);
  }, 120_000); // a whole schema copied: ~45 s on a shared local Postgres

  it("keeps two clients apart under interleaved concurrent requests, by id and by hostname", async () => {
    const shared = directory();
    const request = async (i: number) => {
      const id = i % 2 === 0 ? "gym-a" : "gym-b";
      const admission =
        i % 4 < 2
          ? await shared.environmentFor(id)
          : await shared.clientForHostname(`${id}.fleet.example`);
      if (!admission.served) throw new Error(`${id} refused: ${admission.refused}`);
      const db = dbOf(admission.env);
      await db.batch([
        raw("INSERT INTO core_meta (key, value) VALUES ($1, $2)", [`probe-${i}`, id]),
      ]);
      const seen = await rows<{ value: string }>(
        db,
        "SELECT value FROM core_meta WHERE key LIKE 'probe-%'",
      );
      return { id, seen: seen.map((row) => row.value) };
    };
    const results = await Promise.all(Array.from({ length: 24 }, (_, i) => request(i)));
    for (const { id, seen } of results) {
      expect(seen.length).toBeGreaterThan(0);
      expect(new Set(seen)).toEqual(new Set([id]));
    }
    for (const id of ["gym-a", "gym-b"]) {
      const admission = await shared.environmentFor(id);
      if (!admission.served) throw new Error(`${id} refused`);
      const own = await rows<{ value: string }>(
        dbOf(admission.env),
        "SELECT value FROM core_meta WHERE key LIKE 'probe-%'",
      );
      expect(own).toHaveLength(12);
    }
  });

  it("gives a client it does not have, or does not serve, no environment at all", async () => {
    const shared = directory();
    for (const [id, refused] of [
      ["gym-zzz", "unknown"],
      ["../gym-a", "unknown"],
      ["GYM-A", "unknown"],
      ["gym-paused", "paused"],
      ["gym-moving", "moving"],
      ["gym-behind", "schema-behind"],
    ] as const) {
      const admission = await shared.environmentFor(id);
      expect(admission).toMatchObject({ served: false, refused });
      expect("env" in admission).toBe(false);
    }
    const stranger = await shared.clientForHostname("gym-zzz.fleet.example");
    expect(stranger).toMatchObject({ served: false, refused: "unknown", client: null });
    // A registry that cannot be read (here: the deployment's own schema name, which this run never
    // made) fails the call: the entries' path serves nothing rather than a guess.
    await expect(environmentFor(host, "gym-a")).rejects.toThrow(/registry_meta/);
  });

  it("stops serving a client the registry pauses, at its next read", async () => {
    const shared = directory();
    expect((await shared.environmentFor("gym-b")).served).toBe(true);
    await reg.batch([raw("UPDATE registry_clients SET status = 'paused' WHERE id = 'gym-b'")]);
    expect(await shared.environmentFor("gym-b")).toMatchObject({
      served: false,
      refused: "paused",
    });
    await reg.batch([raw("UPDATE registry_clients SET status = 'active' WHERE id = 'gym-b'")]);
    expect((await shared.environmentFor("gym-b")).served).toBe(true);
  });

  it("fails closed for an active client whose schema is not there: no table, never another's", async () => {
    await addClient("gym-none");
    const admission = await directory().environmentFor("gym-none");
    if (!admission.served) throw new Error("gym-none refused");
    await expect(rows(dbOf(admission.env), "SELECT value FROM core_meta")).rejects.toMatchObject({
      failure: { sqlState: "42P01" },
    });
  });
});

describe("a client's schema, made and dropped", () => {
  it("is named by the registry's rule from a client id, never from anything else", () => {
    expect(clientSchemaName("gym-a")).toBe("c_gym_a");
    expect(clientSchemaName("gym-a-2")).toBe("c_gym_a_2");
    for (const id of [
      "gym_a",
      "Gym-a",
      'a"; DROP SCHEMA registry; --',
      "registry",
      "public",
      "ab",
    ]) {
      expect(() => clientSchemaName(id)).toThrow(/client id/);
    }
    expect(clientSchemaName("gym-a", "x1")).toBe("x1_gym_a");
    expect(() => clientSchemaName("gym-a", "Pg")).toThrow(/prefix/);
    expect(() => clientSchemaName("gym-a", "pg")).toThrow(/not a schema name/);
  });

  it("is made all or nothing: a failure at the last statement leaves no schema", async () => {
    const failing = {
      version,
      statements: [...baseline().statements, "SELECT 1 / 0"],
    };
    await expect(
      createClientSchema(connection, "gym-e", failing, { prefix }),
    ).rejects.toMatchObject({ failure: { sqlState: "22012" } });
    expect(await schemaExists(clientSchemaName("gym-e", prefix))).toBe(false);
  }, 120_000);

  it("refuses to make a client's schema twice and leaves the first as it was", async () => {
    await expect(
      createClientSchema(connection, "gym-a", baseline(), { prefix }),
    ).rejects.toMatchObject({ failure: { sqlState: "42P06" } });
    const admission = await directory().environmentFor("gym-a");
    if (!admission.served) throw new Error("gym-a refused");
    const probes = await rows(
      dbOf(admission.env),
      "SELECT value FROM core_meta WHERE key LIKE 'probe-%'",
    );
    expect(probes).toHaveLength(12);
  });

  it("is dropped whole, and the client's handle then finds nothing", async () => {
    const admission = await directory().environmentFor("gym-b");
    if (!admission.served) throw new Error("gym-b refused");
    await dropClientSchema(connection, "gym-b", { prefix });
    expect(await schemaExists(clientSchemaName("gym-b", prefix))).toBe(false);
    expect(await schemaExists(clientSchemaName("gym-a", prefix))).toBe(true);
    await expect(rows(dbOf(admission.env), "SELECT value FROM core_meta")).rejects.toMatchObject({
      failure: { sqlState: "42P01" },
    });
  });
});

describe("a unit's connection over the binding", () => {
  it("ends server first: Terminate, the server closes, then the client closes its socket", async () => {
    // The client that closes first holds the connection's TIME_WAIT; at a connection a unit,
    // client-first closes through Docker Desktop's port proxy failed new connections with
    // "Connection terminated unexpectedly" (endServerFirst, postgres-fleet.ts).
    const client = await connection.connect();
    const pid = (await client.query<{ pid: number }>("SELECT pg_backend_pid() AS pid")).rows[0]
      ?.pid;
    const heard: Error[] = [];
    client.on("error", (error) => heard.push(error));
    let closedByClient = false;
    const end = client.end.bind(client);
    client.end = (() => {
      closedByClient = true;
      return end();
    }) as typeof client.end;
    const wire = (
      client as unknown as {
        connection: {
          once(event: "end", f: () => void): void;
          stream: { destroyed: boolean; once(event: "close", f: () => void): void };
        };
      }
    ).connection;
    // In Node the socket is a net.Socket, closed once the server has closed its side (in workerd
    // it was the runtime's socket, which endServerFirst closes after the server: `_cfSocket`).
    const socket = wire.stream;
    const socketClosed = new Promise<void>((resolve) => socket.once("close", resolve));
    const ended = new Promise<void>((resolve) => wire.once("end", resolve));
    client.release();
    await ended;
    await socketClosed;
    expect(closedByClient).toBe(false);
    expect(heard).toEqual([]);
    expect(socket.destroyed).toBe(true);
    const other = await connection.connect();
    try {
      const left = await other.query("SELECT 1 FROM pg_stat_activity WHERE pid = $1", [pid]);
      expect(left.rows).toEqual([]);
    } finally {
      other.release();
    }
  });
});
