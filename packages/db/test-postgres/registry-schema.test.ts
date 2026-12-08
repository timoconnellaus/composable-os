// The registry as a Postgres schema (stage 67 step 10; postgres/registry.sql): made once by
// `prepareFleetDatabase`, every SQLite trigger of the registry ported or replaced, its rules held as
// on D1 (the stamp, a client's generation and first service, what never changes, the sender
// domains' trees), and read back through the handle as `readRegistry` reads D1.
import { CompiledQuery } from "kysely";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CrmDb } from "../src/handle.ts";
import { dropSchema } from "../src/postgres.ts";
import {
  prepareFleetDatabase,
  readPostgresRegistry,
  readPostgresRegistryStamp,
  readPostgresSecretRows,
  registryDb,
} from "../src/postgres-fleet.ts";
import type { ClientId } from "../src/registry.ts";
import { testPool, uniqueSchema } from "../testing/postgres.ts";
import { read } from "../testing/postgres-baseline.ts";

const sqliteMigrations = import.meta.glob<string>("../registry-migrations/*.sql", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** SQLite triggers a port replaces under another name, and the trigger that replaces each. */
const REPLACED: Record<string, string> = {
  // One statement-level stamp trigger per table for SQLite's three row triggers.
  ...Object.fromEntries(
    ["clients", "hostnames", "settings", "secrets", "sender_domains"].flatMap((table) =>
      ["insert", "update", "delete"].map((event) => [
        `registry_${table}_stamp_${event}`,
        `registry_${table}_stamp`,
      ]),
    ),
  ),
  // SQLite's AFTER triggers that wrote the new row again: the row is written with them.
  registry_clients_secret_generation: "registry_clients_90_filled",
  registry_clients_first_served_on_insert: "registry_clients_90_filled",
};

const pool = testPool(2);
const schema = uniqueSchema("registry");
let reg: CrmDb;

const run = (text: string, parameters: unknown[] = []) =>
  reg.batch([CompiledQuery.raw(text, parameters)]);
const all = async <R = Record<string, unknown>>(text: string, parameters: unknown[] = []) =>
  (await reg.query.executeQuery<R>(CompiledQuery.raw(text, parameters))).rows;
const addClient = (id: string, extra: { status?: string; imported?: boolean } = {}) =>
  run(
    "INSERT INTO registry_clients (id, environment, status, tier, imported) VALUES ($1, 'live', $2, 'standard', $3)",
    [id, extra.status ?? "active", extra.imported ?? false],
  );

beforeAll(async () => {
  expect(
    await prepareFleetDatabase(pool, read("registry.sql"), { registrySchema: schema }),
  ).toEqual({ registry: "made" });
  reg = registryDb(pool, schema);
});

afterAll(async () => {
  await dropSchema(pool, schema);
});

describe("the registry's schema", () => {
  it("is made once: a second preparation finds it and changes nothing", async () => {
    const stamp = await readPostgresRegistryStamp(reg);
    expect(stamp).toMatch(/^1:[0-9a-f]{16}$/);
    expect(
      await prepareFleetDatabase(pool, read("registry.sql"), { registrySchema: schema }),
    ).toEqual({ registry: "there" });
    expect(await readPostgresRegistryStamp(reg)).toBe(stamp);
  });

  it("ports every SQLite trigger of the registry, or names the trigger that replaces it", async () => {
    const sqlite = Object.values(sqliteMigrations).flatMap((text) =>
      [...text.matchAll(/CREATE TRIGGER (?:IF NOT EXISTS )?(\w+)/g)].map((m) => m[1] as string),
    );
    // Dropped and made again by later migrations: each name once.
    const names = [...new Set(sqlite)];
    expect(names.length).toBeGreaterThan(30);
    const ported = (
      await all<{ name: string }>(
        "SELECT tgname AS name FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = $1 AND NOT t.tgisinternal",
        [schema],
      )
    ).map((row) => row.name);
    const bare = new Map(
      ported.map((name) => [name.replace(/^(registry_[a-z_]+?)_\d\d_/, "$1_"), name]),
    );
    const missing = names.filter((name) => {
      const replacement = REPLACED[name];
      return replacement ? !ported.includes(replacement) : !bare.has(name);
    });
    expect(missing).toEqual([]);
  });

  it("moves the stamp with every write a host reads, and not with the operator's own tables", async () => {
    const stamps: string[] = [await readPostgresRegistryStamp(reg)];
    const moved = async (work: () => Promise<void>) => {
      await work();
      stamps.push(await readPostgresRegistryStamp(reg));
      return stamps.at(-1) !== stamps.at(-2);
    };
    expect(await moved(() => addClient("stamp-a"))).toBe(true);
    expect(
      await moved(() =>
        run(
          "INSERT INTO registry_hostnames (hostname, client, surface, verified) VALUES ('a.fleet.example', 'stamp-a', 'staff', true)",
        ),
      ),
    ).toBe(true);
    expect(
      await moved(() =>
        run(
          "INSERT INTO registry_settings (client, name, value) VALUES ('stamp-a', 'APPROVAL_FLOOR', 'high')",
        ),
      ),
    ).toBe(true);
    expect(
      await moved(() =>
        run(
          "INSERT INTO registry_sender_domains (domain, client) VALUES ('stamp-a.example', 'stamp-a')",
        ),
      ),
    ).toBe(true);
    expect(
      await moved(() => run("UPDATE registry_clients SET status = 'paused' WHERE id = 'stamp-a'")),
    ).toBe(true);
    expect(
      await moved(() =>
        run(
          "INSERT INTO registry_operations (id, kind, client, state) VALUES ('op-000001', 'add', 'stamp-a', '{\"step\": 1}'::jsonb)",
        ),
      ),
    ).toBe(false);
    expect(await moved(() => run("DELETE FROM registry_clients WHERE id = 'stamp-a'"))).toBe(true);
    expect(new Set(stamps.map((s) => s.split(":")[1])).size).toBe(stamps.length - 1);
  });

  it("gives a new client its secret generation and first service, and refuses either supplied", async () => {
    await addClient("fresh-a");
    await addClient("fresh-b", { status: "paused" });
    const [a, b] = await all<{
      id: string;
      secret_generation: string;
      first_served_at: string | null;
    }>(
      "SELECT id, secret_generation, first_served_at FROM registry_clients WHERE id IN ('fresh-a', 'fresh-b') ORDER BY id",
    );
    expect(a?.secret_generation).toMatch(/^[0-9a-f]{32}$/);
    expect(b?.secret_generation).toMatch(/^[0-9a-f]{32}$/);
    expect(a?.secret_generation).not.toBe(b?.secret_generation);
    expect(a?.first_served_at).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/);
    expect(b?.first_served_at).toBeNull();
    await run("UPDATE registry_clients SET status = 'active' WHERE id = 'fresh-b'");
    const [served] = await all<{ first_served_at: string | null }>(
      "SELECT first_served_at FROM registry_clients WHERE id = 'fresh-b'",
    );
    expect(served?.first_served_at).not.toBeNull();
    await expect(
      run(
        "INSERT INTO registry_clients (id, environment, tier, secret_generation) VALUES ('fresh-c', 'live', 'standard', $1)",
        ["0".repeat(32)],
      ),
    ).rejects.toThrow("a client's secret generation is written by the registry, never supplied");
    await expect(
      run(
        "INSERT INTO registry_clients (id, environment, tier, first_served_at) VALUES ('fresh-c', 'live', 'standard', now())",
      ),
    ).rejects.toThrow("when a client was first served is written by the registry, never supplied");
  });

  it("never changes a client's id, environment, import or generation, and never reuses an id", async () => {
    await addClient("fixed-a");
    for (const [set, message] of [
      ["id = 'fixed-b'", "a client's id never changes"],
      ["environment = 'staging'", "a client's environment never changes"],
      ["imported = true", "whether a client was imported is set when it is added, never changed"],
      ["secret_generation = NULL", "a client's secret generation never changes"],
      ["first_served_at = NULL", "when a client was first served is written once, never changed"],
    ] as const) {
      await expect(run(`UPDATE registry_clients SET ${set} WHERE id = 'fixed-a'`)).rejects.toThrow(
        message,
      );
    }
    // Several at once: the one SQLite fired first is the one raised.
    await expect(
      run(
        "UPDATE registry_clients SET environment = 'staging', id = 'fixed-b' WHERE id = 'fixed-a'",
      ),
    ).rejects.toThrow("a client's environment never changes");
    await expect(addClient("fixed-a")).rejects.toThrow(
      "a client's id is never used again, nor added twice",
    );
    await run("DELETE FROM registry_clients WHERE id = 'fixed-a'");
    expect(await all("SELECT id FROM registry_removed_clients WHERE id = 'fixed-a'")).toHaveLength(
      1,
    );
    await expect(addClient("fixed-a")).rejects.toThrow(
      "a client's id is never used again, nor added twice",
    );
  });

  it("holds the shapes SQLite's checks held", async () => {
    for (const id of ["ab", "1abc", "abc-", "a--b", "Abc", "a_bc"]) {
      await expect(addClient(id)).rejects.toMatchObject({ failure: { kind: "check" } });
    }
    await addClient("shape-a");
    for (const hostname of [
      "-a.example",
      "a..example",
      "a.example.",
      "a.example.123",
      "A.example",
      "a_b.example",
    ]) {
      await expect(
        run(
          "INSERT INTO registry_hostnames (hostname, client, surface) VALUES ($1, 'shape-a', 'web')",
          [hostname],
        ),
      ).rejects.toMatchObject({ failure: { kind: "check" } });
    }
    await expect(
      run(
        "INSERT INTO registry_hostnames (hostname, client, surface, is_primary) VALUES ('p.example', 'shape-a', 'web', true)",
      ),
    ).rejects.toMatchObject({ failure: { kind: "check" } });
    await expect(
      run(
        "INSERT INTO registry_sender_domains (domain, client, verified) VALUES ('mail.example', 'shape-a', true)",
      ),
    ).rejects.toMatchObject({ failure: { kind: "check" } });
  });

  it("keeps sender domains to one client's tree and makes a handed-over or renamed one unverified", async () => {
    await addClient("send-a");
    await addClient("send-b");
    await run(
      "INSERT INTO registry_sender_domains (domain, client, verified, verified_at) VALUES ('a.example', 'send-a', true, now())",
    );
    await expect(
      run(
        "INSERT INTO registry_sender_domains (domain, client) VALUES ('mail.a.example', 'send-b')",
      ),
    ).rejects.toThrow("a sender domain under or over another client's is refused");
    await run(
      "INSERT INTO registry_sender_domains (domain, client) VALUES ('mail.a.example', 'send-a')",
    );
    await expect(
      run("UPDATE registry_sender_domains SET client = 'send-b' WHERE domain = 'a.example'"),
    ).rejects.toThrow("a sender domain given to another client starts unverified");
    await expect(
      run("UPDATE registry_sender_domains SET domain = 'b.example' WHERE domain = 'a.example'"),
    ).rejects.toThrow("a sender domain renamed starts unverified");
  });

  it("keeps imported secrets to an imported client, and reads sealed bytes back as bytes", async () => {
    await addClient("seal-a");
    await addClient("seal-b", { imported: true });
    const enc = new Uint8Array(32).fill(7);
    const ciphertext = new Uint8Array(20).fill(9);
    await expect(
      run(
        "INSERT INTO registry_secrets (client, name, kind, enc, ciphertext, key_id) VALUES ('seal-a', 'STAFF_AUTH_SECRET', 'imported', $1, $2, 'k2-0123456789abcdef')",
        [enc, ciphertext],
      ),
    ).rejects.toThrow("imported secrets are only for a client added as imported");
    await run(
      "INSERT INTO registry_secrets (client, name, kind, enc, ciphertext, key_id) VALUES ('seal-b', 'STAFF_AUTH_SECRET', 'imported', $1, $2, 'k2-0123456789abcdef')",
      [enc, ciphertext],
    );
    const [row] = await readPostgresSecretRows(reg, "seal-b" as ClientId);
    if (!row) throw new Error("expected the sealed row");
    expect(row.name).toBe("STAFF_AUTH_SECRET");
    expect([...(row.enc as Uint8Array)]).toEqual([...enc]);
    expect([...(row.ciphertext as Uint8Array)]).toEqual([...ciphertext]);
  });

  it("reads back as the D1 registry reads: clients, settings, verified hostnames, addresses, senders", async () => {
    await addClient("read-a");
    await run(
      "INSERT INTO registry_hostnames (hostname, client, surface, verified, is_primary) VALUES ('read-a.fleet.example', 'read-a', 'staff', true, true), ('www.read-a.example', 'read-a', 'web', true, false), ('new.read-a.example', 'read-a', 'web', false, false)",
    );
    await run(
      "INSERT INTO registry_settings (client, name, value) VALUES ('read-a', 'APPROVAL_FLOOR', 'high'), ('read-a', 'NOT_A_SETTING', 'x')",
    );
    await run(
      "INSERT INTO registry_sender_domains (domain, client, verified, verified_at) VALUES ('read-a.example', 'read-a', true, now())",
    );
    await run("UPDATE registry_clients SET schema_version = 1870 WHERE id = 'read-a'");
    const snapshot = await readPostgresRegistry(reg);
    expect(snapshot.stamp).toBe(await readPostgresRegistryStamp(reg));
    const client = snapshot.clients.get("read-a" as ClientId);
    expect(client).toMatchObject({
      id: "read-a",
      environment: "live",
      status: "active",
      tier: "standard",
      schemaVersion: 1870,
      imported: false,
    });
    expect(client?.secretGeneration).toMatch(/^[0-9a-f]{32}$/);
    expect(snapshot.clients.get("seal-b" as ClientId)?.imported).toBe(true);
    expect(snapshot.settings.get("read-a" as ClientId)).toEqual({ APPROVAL_FLOOR: "high" });
    expect(snapshot.problems).toContain(
      "setting NOT_A_SETTING of read-a left out: not a client setting",
    );
    expect(snapshot.hostnames.get("read-a.fleet.example")).toEqual({
      hostname: "read-a.fleet.example",
      client: "read-a",
      surface: "staff",
      primary: true,
    });
    expect(snapshot.unverified.has("new.read-a.example")).toBe(true);
    expect(snapshot.addresses.get("read-a" as ClientId)).toMatchObject({
      staff: "read-a.fleet.example",
      web: "www.read-a.example",
    });
    expect(snapshot.senderDomains.get("read-a" as ClientId)).toEqual(["read-a.example"]);
  });
});
