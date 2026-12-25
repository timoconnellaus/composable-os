// The registry's rules for a product's domain (stage 133, ADR 1820): what each client's hostnames
// and sender domains under it may be, whichever order the rows come in, and a registry made before
// the stage given the rules by the next upgrade.
import { CompiledQuery } from "kysely";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { withoutFleetOrigins } from "../src/client-environment-build.ts";
import { createPostgresPool, dropSchema } from "../src/postgres.ts";
import {
  prepareFleetDatabase,
  REGISTRY_UPGRADE_MARK,
  readPostgresRegistryStamp,
  readPostgresWebHostname,
  registryDb,
} from "../src/postgres-fleet.ts";
import { registryStatements } from "../src/postgres-operator.ts";
import { type RegistryRows, registrySnapshotOf } from "../src/registry.ts";
import { addSenderDomain } from "../src/registry-senders.ts";
import type { RegistryStatement } from "../src/registry-statements.ts";
import {
  addHostname,
  readProductDomains,
  removeProductDomain,
  setClientSetting,
  setProductDomain,
} from "../src/registry-writes.ts";
import { env } from "../testing/env.ts";
import { read } from "../testing/postgres-baseline.ts";
import {
  connection,
  emptyRegistry,
  insertClient,
  insertHostname,
  migrateRegistry,
  readRegistry,
  registry,
  registryHandle,
  registrySchema,
} from "./registry-fixtures.ts";

const GYMS = "gymproduct.example";
const TRADES = "tradesproduct.example";
const A = "gym-a" as never;
const B = "gym-b" as never;

const sender = (domain: string, client: string): RegistryStatement =>
  registry
    .prepare("INSERT INTO registry_sender_domains (domain, client, verified) VALUES (?, ?, FALSE)")
    .bind(domain, client);

beforeAll(migrateRegistry);
beforeEach(async () => {
  await emptyRegistry();
  await registry.batch([
    insertClient(registry, { id: "gym-a" }),
    insertClient(registry, { id: "gym-b" }),
  ]);
});

/** Hostnames no client may have under a product's domain, as gym-b's. */
const MISPLACED = [
  [GYMS, "staff"],
  [`gym-a.${GYMS}`, "staff"],
  [`gym-a-desk.${GYMS}`, "desk"],
  [`admin.${GYMS}`, "staff"],
  [`x.gym-b.${GYMS}`, "staff"],
  [`gym-b.${GYMS}`, "desk"],
  [`gym-b-desk.${GYMS}`, "staff"],
  [`gym-b.${GYMS}`, "web"],
  [`www.${GYMS}`, "web"],
] as const;

describe("a hostname under a product's domain", () => {
  it("is its client's own staff or desk name there: both clients side by side", async () => {
    await setProductDomain(registry, "gym", GYMS);
    await setProductDomain(registry, "tradies", TRADES);
    await registry.batch([
      insertHostname(registry, `gym-a.${GYMS}`, "gym-a", "staff", true, true),
      insertHostname(registry, `gym-a-desk.${GYMS}`, "gym-a", "desk", true, true),
      insertHostname(registry, `gym-b.${GYMS}`, "gym-b", "staff", true, true),
      // A name that only ends alike is not under it.
      insertHostname(registry, `www.not${GYMS}`, "gym-b", "web", true, true),
    ]);
    const snapshot = await readRegistry();
    expect(snapshot.problems).toEqual([]);
    expect(snapshot.hostnames.get(`gym-a.${GYMS}`)?.client).toBe("gym-a");
    expect(snapshot.hostnames.get(`gym-b.${GYMS}`)?.client).toBe("gym-b");
    expect(snapshot.productDomains).toEqual([
      { domain: GYMS, product: "gym", current: true },
      { domain: TRADES, product: "tradies", current: true },
    ]);
  });

  it("is refused in any other form, by the trigger and by the writer", async () => {
    await setProductDomain(registry, "gym", GYMS);
    for (const [hostname, surface] of MISPLACED) {
      await expect(
        insertHostname(registry, hostname, "gym-b", surface).run(),
        `${surface} ${hostname}`,
      ).rejects.toThrow(/own staff or desk name/);
      await expect(addHostname(registry, B, hostname, surface)).rejects.toThrow();
    }
    await expect(
      registry
        .prepare(
          "INSERT INTO registry_hostnames (hostname, client, surface, verified, is_primary) VALUES (?, 'gym-b', 'preview', TRUE, TRUE)",
        )
        .bind(`gym-b.${GYMS}`)
        .run(),
    ).rejects.toThrow(/own staff or desk name/);
    // Nor by changing a row that was right.
    await insertHostname(registry, `gym-b.${GYMS}`, "gym-b", "staff").run();
    await expect(
      registry
        .prepare("UPDATE registry_hostnames SET surface = 'web' WHERE hostname = ?")
        .bind(`gym-b.${GYMS}`)
        .run(),
    ).rejects.toThrow();
  });

  it("holds in the other order: the domain is refused while such a row is there", async () => {
    for (const [hostname, surface] of MISPLACED) {
      await insertHostname(registry, hostname, "gym-b", surface).run();
      await expect(setProductDomain(registry, "gym", GYMS), hostname).rejects.toThrow(
        /another hostname under that domain/,
      );
      await registry.prepare("DELETE FROM registry_hostnames").run();
    }
    expect(await readProductDomains(registry)).toEqual([]);
  });

  it("holds when both are written at the same time: one of the two is refused", async () => {
    for (let round = 0; round < 8; round++) {
      const results = await Promise.allSettled([
        setProductDomain(registry, "gym", GYMS),
        insertHostname(registry, `gym-a.${GYMS}`, "gym-b", "staff").run(),
      ]);
      expect(results.filter((r) => r.status === "rejected").length).toBe(1);
      await registry.prepare("DELETE FROM registry_hostnames").run();
      await registry.prepare("DELETE FROM registry_product_domains").run();
    }
  });

  it("is written beside another client's without either waiting for ever for the other", async () => {
    await setProductDomain(registry, "gym", GYMS);
    // As SQL run by hand does, past the lock the operator's own writes take first: one session
    // writes a client, then its hostname; the other writes a hostname in between. Each needs the
    // version's row and the product domains' lock.
    const pool = createPostgresPool(env.HYPERDRIVE.connectionString, { max: 2 });
    const [one, two] = [await pool.connect(), await pool.connect()];
    const hostname =
      "INSERT INTO registry_hostnames (hostname, client, surface, verified, is_primary) VALUES ($1, $2, 'staff', FALSE, FALSE)";
    try {
      for (const session of [one, two]) {
        await session.query(`SET search_path TO "${registrySchema}"`);
        await session.query("BEGIN");
      }
      await one.query(
        "INSERT INTO registry_clients (id, environment, tier) VALUES ('gym-c', 'live', 'standard')",
      );
      const beside = two
        .query(hostname, [`gym-b.${GYMS}`, "gym-b"])
        .then(() => two.query("COMMIT"));
      await new Promise((resolve) => setTimeout(resolve, 200));
      const added = one.query(hostname, [`gym-c.${GYMS}`, "gym-c"]).then(() => one.query("COMMIT"));
      const results = await Promise.allSettled([added, beside]);
      expect(results.map((r) => r.status)).toEqual(["fulfilled", "fulfilled"]);
    } finally {
      for (const session of [one, two]) session.release(true);
      await pool.end();
    }
  });

  it("is not another client's id: no client is called `<id>-desk`", async () => {
    await expect(insertClient(registry, { id: "gym-a-desk" }).run()).rejects.toThrow(/desk name/);
  });

  it("is not served when such a row is there all the same", async () => {
    const at = "2026-12-23T00:00:00.000Z";
    const rows: RegistryRows = {
      meta: [{ value: "1", nonce: "0".repeat(16) }],
      clients: ["gym-a", "gym-b"].map((id) => ({
        id,
        environment: "live",
        status: "active",
        tier: "standard",
        schema_version: 1,
        secret_generation: "a".repeat(32),
        imported: false,
        created_at: at,
      })),
      settings: [],
      hostnames: [
        [`gym-a.${GYMS}`, "gym-b"],
        [`gym-b.${GYMS}`, "gym-b"],
      ].map(([hostname, client]) => ({
        hostname,
        client,
        surface: "staff",
        verified: true,
        is_primary: false,
      })),
      senders: [{ domain: `gym-a.${GYMS}`, client: "gym-b", verified: true }],
      productDomains: [{ domain: GYMS, product: "gym", is_current: true }],
    } as never;
    const snapshot = registrySnapshotOf(rows);
    expect([...snapshot.hostnames.keys()]).toEqual([`gym-b.${GYMS}`]);
    expect(snapshot.senderDomains.size).toBe(0);
    expect(snapshot.problems).toHaveLength(2);
  });

  it("is never answered as a client's own web pages, whatever the row says", async () => {
    await insertHostname(registry, `www.${GYMS}`, "gym-b", "web").run();
    expect((await readPostgresWebHostname(registryHandle, `www.${GYMS}`))?.client).toBe("gym-b");
    await registry.batch([
      registry.prepare(
        "ALTER TABLE registry_product_domains DISABLE TRIGGER registry_product_domains_10_insert",
      ),
      registry
        .prepare("INSERT INTO registry_product_domains (domain, product) VALUES (?, 'gym')")
        .bind(GYMS),
      registry.prepare(
        "ALTER TABLE registry_product_domains ENABLE TRIGGER registry_product_domains_10_insert",
      ),
    ]);
    expect(await readPostgresWebHostname(registryHandle, `www.${GYMS}`)).toBeNull();
  });
});

describe("a sender domain under a product's domain", () => {
  it("is its client's own name there or below it, never the bare domain or a neighbour's", async () => {
    await setProductDomain(registry, "gym", GYMS);
    for (const domain of [GYMS, `gym-a.${GYMS}`, `mail.gym-a.${GYMS}`, `mail.${GYMS}`]) {
      await expect(sender(domain, "gym-b").run(), domain).rejects.toThrow(/own name there/);
      await expect(addSenderDomain(registry, B, domain)).rejects.toThrow(/Not a sender domain/);
    }
    await addSenderDomain(registry, A, `gym-a.${GYMS}`);
    await addSenderDomain(registry, B, `mail.gym-b.${GYMS}`);
  });

  it("holds in the other order", async () => {
    for (const domain of [GYMS, `gym-a.${GYMS}`]) {
      await sender(domain, "gym-b").run();
      await expect(setProductDomain(registry, "gym", GYMS), domain).rejects.toThrow(
        /another sender domain/,
      );
      await registry.prepare("DELETE FROM registry_sender_domains").run();
    }
  });
});

describe("a product's domains", () => {
  it("are one product's, one of them current, and removed only when no client is on one", async () => {
    await setProductDomain(registry, "gym", GYMS);
    await expect(setProductDomain(registry, "tradies", GYMS)).rejects.toThrow(/another product/);
    await expect(setProductDomain(registry, "tradies", `x.${GYMS}`)).rejects.toThrow(/under or/);
    await expect(
      registry.prepare("UPDATE registry_product_domains SET product = 'tradies'").run(),
    ).rejects.toThrow(/not renamed/);
    await setProductDomain(registry, "gym", "newname.example");
    expect((await readProductDomains(registry)).filter((d) => d.current)).toEqual([
      { domain: "newname.example", product: "gym", current: true },
    ]);
    // Back again: the first is current, and nothing is lost.
    await setProductDomain(registry, "gym", GYMS);
    expect(await readProductDomains(registry)).toHaveLength(2);
    await insertHostname(registry, `gym-a.${GYMS}`, "gym-a", "staff", false).run();
    await expect(removeProductDomain(registry, GYMS)).rejects.toThrow(/not removed while/);
    await registry.prepare("DELETE FROM registry_hostnames").run();
    await removeProductDomain(registry, GYMS);
    expect(await readProductDomains(registry)).toHaveLength(1);
  });

  it("hold no allowed origin, set by the operator or left in a client's settings", async () => {
    await setProductDomain(registry, "gym", GYMS);
    await expect(
      setClientSetting(registry, B, "API_ALLOWED_ORIGINS", `https://gym-a.${GYMS}`, {
        fleetDomain: "fleet.example",
      }),
    ).rejects.toThrow(/customers share/);
    const listed = `https://site.example, https://gym-a.${GYMS}, https://${GYMS}`;
    for (const callback of ["callback.fleet.example", undefined]) {
      expect(withoutFleetOrigins(listed, callback, [], [GYMS])).toMatch(
        /^https:\/\/site\.example$/,
      );
    }
  });

  it("move the registry's stamp, so a running host reads the change", async () => {
    const before = await readPostgresRegistryStamp(registryHandle);
    await setProductDomain(registry, "gym", GYMS);
    expect(await readPostgresRegistryStamp(registryHandle)).not.toBe(before);
  });
});

describe("a registry made before the stage", () => {
  it("is given the table and its rules by the next preparation, once, its rows kept", async () => {
    const schema = `old${crypto.getRandomValues(new Uint32Array(1))[0]}`;
    const file = read("registry.sql");
    const mark = file.indexOf(`${REGISTRY_UPGRADE_MARK}\n`);
    expect(mark).toBeGreaterThan(0);
    const db = registryDb(connection, schema);
    const old = registryStatements(db);
    try {
      expect(
        await prepareFleetDatabase(connection, file.slice(0, mark), { registrySchema: schema }),
      ).toEqual({ registry: "made" });
      await insertClient(old, { id: "gym-a" }).run();
      await insertHostname(old, "admin.gym-a.example", "gym-a").run();
      expect(await readProductDomains(old)).toEqual([]);
      for (let run = 0; run < 2; run++) {
        expect(await prepareFleetDatabase(connection, file, { registrySchema: schema })).toEqual({
          registry: "there",
        });
      }
      await setProductDomain(old, "gym", GYMS);
      await prepareFleetDatabase(connection, file, { registrySchema: schema });
      expect(await readProductDomains(old)).toHaveLength(1);
      await expect(insertHostname(old, `x.${GYMS}`, "gym-a", "staff").run()).rejects.toThrow(
        /own staff or desk name/,
      );
      const kept = await db.query.executeQuery<{ hostname: string }>(
        CompiledQuery.raw("SELECT hostname FROM registry_hostnames"),
      );
      expect(kept.rows).toEqual([{ hostname: "admin.gym-a.example" }]);
    } finally {
      await dropSchema(connection, schema);
    }
  });
});
