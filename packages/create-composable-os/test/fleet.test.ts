// The operator's commands for a host of many clients (stage 66 step 7, ADR 0618), criteria 11 to 13:
// `cos client add`, `cos fleet upgrade` across clients, export, import and remove, against the
// registry's real schema (registry.sql, on the local test Postgres) and a stand-in for the
// operator's Worker (whose own code is tested on a real client's schema in packages/db's
// operator.test.ts).
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Migration, MigrationLevel } from "@composable-os/db";
import type { RegistryStatements } from "@composable-os/db/postgres-operator";
import type { ClientId } from "@composable-os/db/registry";
import { newHostKeys } from "@composable-os/db/registry-sealing";
import {
  readClient,
  removeClientRows,
  unfinishedOperation,
  wasRemoved,
} from "@composable-os/db/registry-writes";
import { repositoryPackIds } from "@composable-os/product/packs";
import { productById, releasedProducts } from "@composable-os/products/built";
import { beforeEach, describe, expect, it } from "vitest";
import {
  addClient as addClientCommand,
  canonicalDomain,
  exportClient,
  type FleetContext,
  hostnameProblem,
  importClient,
  registrableDomain,
  removeClient,
  setSecret,
} from "../src/fleet/clients.ts";
import type { Operator } from "../src/fleet/operator-client.ts";
import { lazyOperator } from "../src/fleet/session.ts";
import type { Io } from "../src/io.ts";
import { readRegistry, testRegistry } from "./registry.ts";

/** `cos client add`, with the packs every client must be given (review of #553). */
const addClient = (c: FleetContext, input: Parameters<typeof addClientCommand>[1]) =>
  addClientCommand(c, { ...input, settings: { COS_PRODUCT: "fixture-b", ...input.settings } });

const migrations = (n: number): Migration[] =>
  Array.from({ length: n }, (_, i) => ({
    name: `${String(i + 1).padStart(4, "0")}_m.sql`,
    queries: [`CREATE TABLE t${i + 1} (v)`],
  }));

/** The operator's Worker as the commands see it, over in-memory clients' databases. */
class FakeOperator implements Operator {
  dbs = new Map<string, { applied: string[]; rows: Record<string, number>; erased?: boolean }>();
  files = new Map<string, Uint8Array>();
  exports = new Map<string, Uint8Array>();
  calls: string[] = [];
  /** A client whose next migration of this name fails. */
  failOn: { client: string; migration: string } | null = null;
  /** A client whose next migrate throws (a lost connection). */
  throwOn: string | null = null;
  /** A client whose next migrate applies every migration, then throws (its answer lost). */
  applyThenThrowOn: string | null = null;
  extensions: Record<string, { id: string; source: string; status: string; contract: number }[]> =
    {};
  secrets: Record<string, Record<string, string>> = {};
  /** The Stream ids a client's database names (core_media), by client. */
  mediaVideos: Record<string, string[]> = {};
  /** The registry this operator's Worker is the fleet's of (the test's own by default). */
  registry: RegistryStatements | null = null;
  /** Called before each action (a test reads the registry as the runner would). */
  onOp: ((action: string, body: Record<string, unknown>) => Promise<void>) | null = null;
  db(client: string) {
    let db = this.dbs.get(client);
    if (!db) {
      db = { applied: [], rows: {} };
      this.dbs.set(client, db);
    }
    return db;
  }
  level(client: string): MigrationLevel {
    const applied = this.db(client).applied;
    const highest = applied.length ? Number(applied.at(-1)?.slice(0, 4)) : null;
    return {
      latest: applied.at(-1) ?? null,
      applied: applied.length,
      schemaVersion: highest,
      expectedSchemaVersion: highest ?? 0,
      upToDate: true,
    };
  }
  async op<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
    const client = body.client as string;
    this.calls.push(`${action}${client ? ` ${client}` : ""}`);
    await this.onOp?.(action, body);
    const r = (v: unknown) => v as T;
    switch (action) {
      case "health":
        return r({ ok: true });
      case "level":
        return r(this.level(client));
      case "place":
        return r({ first: true });
      case "migrate": {
        if (this.throwOn === client) {
          this.throwOn = null;
          throw new Error("connection lost");
        }
        const db = this.db(client);
        if (this.applyThenThrowOn === client) {
          this.applyThenThrowOn = null;
          for (const m of body.migrations as Migration[]) {
            if (!db.applied.includes(m.name)) db.applied.push(m.name);
          }
          throw new Error("the answer was lost after the migrations applied");
        }
        // One transaction (stage 67 step 11): a failure applies none of this call's migrations.
        const applied: string[] = [];
        for (const m of body.migrations as Migration[]) {
          if (db.applied.includes(m.name)) continue;
          if (this.failOn?.client === client && this.failOn.migration === m.name) {
            this.failOn = null;
            db.applied = db.applied.filter((name) => !applied.includes(name));
            return r({
              applied: [],
              failed: { name: m.name, error: "no such table" },
              level: this.level(client),
            });
          }
          db.applied.push(m.name);
          applied.push(m.name);
        }
        return r({ applied, failed: null, level: this.level(client) });
      }
      case "query":
        if (String(body.sql).includes("core_media")) {
          return r({
            results: (this.mediaVideos[client] ?? []).map((uid) => ({ stream_uid: uid })),
          });
        }
        return r({ results: this.extensions[client] ?? [] });
      case "export-db-part": {
        const path = `${body.exportKey}/database/000000.json`;
        const part = {
          format: "cos-sql-export/1",
          id: "x",
          index: 0,
          statements: [JSON.stringify(this.db(client))],
          last: true,
          counts: this.db(client).rows,
        };
        const bytes = new TextEncoder().encode(JSON.stringify(part));
        this.exports.set(path, bytes);
        const { createHash } = await import("node:crypto");
        return r({
          index: 0,
          last: true,
          statements: 1,
          path,
          next: null,
          counts: part.counts,
          sha256: createHash("sha256").update(bytes).digest("hex"),
        });
      }
      case "export-files-page": {
        const { createHash } = await import("node:crypto");
        const files = [];
        for (const [key, bytes] of this.files) {
          if (!key.startsWith(`${client}/`)) continue;
          const own = key.slice(client.length + 1);
          this.exports.set(`${body.exportKey}/files/${own}`, bytes);
          files.push({
            key: own,
            size: bytes.length,
            sha256: createHash("sha256").update(bytes).digest("hex"),
          });
        }
        return r({ files, next: null });
      }
      case "export-manifest":
        this.exports.set(
          `${body.exportKey}/manifest.json`,
          new TextEncoder().encode(JSON.stringify(body.manifest)),
        );
        return r({});
      case "import-db-part": {
        const part = body.part as { statements: string[] };
        const copied = JSON.parse(part.statements[0] as string);
        this.dbs.set(client, { ...copied, applied: [...copied.applied] });
        return r({ applied: true, done: true });
      }
      case "requeue-embeddings":
        return r({ queued: 0 });
      case "secrets-export":
        return r({ derived: this.secrets[client] ?? {}, given: {}, problems: [] });
      case "erase-db":
        this.dbs.set(client, { applied: [], rows: {}, erased: true });
        return r({ ok: true, deferred: "remove-client" });
      case "remove-client":
        // Its schema and its registry rows in one transaction, as the operator's Worker does.
        await removeClientRows(this.registry ?? registry, client as ClientId);
        return r({ ok: true });
      case "files-delete-page": {
        let deleted = 0;
        for (const key of [...this.files.keys()]) {
          if (key.startsWith(`${client}/`)) {
            this.files.delete(key);
            deleted += 1;
          }
        }
        return r({ deleted, more: false });
      }
      default:
        throw new Error(`no such action ${action}`);
    }
  }
  async putFile(client: string, key: string, bytes: Uint8Array) {
    this.files.set(`${client}/${key}`, bytes);
  }
  async getExport(path: string) {
    const bytes = this.exports.get(path);
    if (!bytes) throw new Error(`no ${path}`);
    return bytes;
  }
}

function testIo(answers: string[] = [], interactive = false) {
  const lines: string[] = [];
  const io: Io = {
    interactive,
    out: (l) => lines.push(l),
    err: (l) => lines.push(l),
    ask: async () => answers.shift() ?? "",
  };
  return { io, lines };
}

let registry: RegistryStatements;
let operator: FakeOperator;
let keys: Awaited<ReturnType<typeof newHostKeys>>;
let out: ReturnType<typeof testIo>;
const ctx = (over: Partial<FleetContext> = {}): FleetContext => ({
  registry,
  operator,
  fleet: {
    environment: "live",
    callbackHostname: "callback.fleet.example",
    domain: "fleet.example",
    secretsPublicKey: keys.secretsPublicKey,
  },
  migrations: migrations(3),
  // The installed release: every pack here, and the products its kit's products.json names
  // (stage 92 Part B), which a client's product is checked against.
  packs: { carried: repositoryPackIds(REPO_ROOT), requires: {}, products: releasedProducts() },
  io: out.io,
  yes: false,
  dryRun: false,
  ...over,
});
const id = (s: string) => s as ClientId;
const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

beforeEach(async () => {
  registry = await testRegistry();
  operator = new FakeOperator();
  keys ??= await newHostKeys();
  out = testIo();
});

describe("cos client add (criterion 11)", () => {
  it("makes a working client with no Worker upload, in under a minute, and prints its hostname", async () => {
    const started = Date.now();
    expect(await addClient(ctx(), { id: "gym-a", locationHint: "oc" })).toBe(0);
    expect(Date.now() - started).toBeLessThan(60_000);
    expect(await readClient(registry, id("gym-a"))).toMatchObject({
      status: "active",
      schemaVersion: 3,
    });
    const snapshot = await readRegistry(registry);
    expect(snapshot.addresses.get(id("gym-a"))).toMatchObject({
      staff: "gym-a-admin.fleet.example",
      web: null,
    });
    expect(operator.calls).toEqual(["place gym-a", "migrate gym-a"]);
    expect(out.lines.join("\n")).toContain("with no Worker uploaded");
    expect(out.lines.join("\n")).toContain("staff https://gym-a-admin.fleet.example");
    // Once added it is a client: a second add is refused.
    await expect(addClient(ctx(), { id: "gym-a" })).rejects.toThrow(/already a client/);
    // A client's own domain needs the fleet's zone (and Cloudflare for SaaS on it): refused here,
    // before anything is written (stage 66 step 8; the own-domain tests are below).
    await expect(
      addClient(ctx(), { id: "gym-b", webHostname: "www.gym-b.example" }),
    ).rejects.toThrow(/zone is not known/);
    expect(await readClient(registry, id("gym-b"))).toBeNull();
  });

  it("never puts a client's web app on the fleet's domain beside the staff hostnames (no Public Suffix listing)", async () => {
    await expect(
      addClient(ctx(), { id: "gym-a", webHostname: "gym-a.fleet.example" }),
    ).rejects.toThrow(/never on the fleet's domain/);
    expect(await readClient(registry, id("gym-a"))).toBeNull();
    // With none named, it has only its staff hostname.
    await addClient(ctx(), { id: "gym-a" });
    expect((await readRegistry(registry)).addresses.get(id("gym-a"))?.web).toBeNull();
  });

  it("refuses a web hostname anywhere under the fleet domain's registrable domain, whatever the domain's spelling (review of #526, S3)", async () => {
    // P2: a sibling under the same registrable domain.
    const sibling = ctx({ fleet: { ...ctx().fleet, domain: "clients.fleet.example" } });
    await expect(
      addClient(sibling, { id: "gym-a", webHostname: "www.fleet.example" }),
    ).rejects.toThrow(/never on the fleet's domain/);
    // P3: a fleet domain written in another case, with a trailing dot.
    const spelled = ctx({ fleet: { ...ctx().fleet, domain: "Fleet.Example." } });
    await expect(
      addClient(spelled, { id: "gym-a", webHostname: "shop.fleet.example" }),
    ).rejects.toThrow(/never on the fleet's domain/);
    expect(await readClient(registry, id("gym-a"))).toBeNull();
    expect(canonicalDomain("Fleet.Example.")).toBe("fleet.example");
    expect(canonicalDomain("bücher.example")).toBe("xn--bcher-kva.example");
    expect(canonicalDomain("not a domain")).toBeNull();
    expect(registrableDomain("clients.fleet.example")).toBe("fleet.example");
    expect(registrableDomain("a.fleet.co.uk")).toBe("fleet.co.uk");
    // Its own domain is fine.
    expect(hostnameProblem(sibling.fleet, "www.gym-a.example", "web")).toBeNull();
  });

  it("changes nothing on a dry run", async () => {
    await addClient(ctx({ dryRun: true }), { id: "gym-a" });
    expect(await readClient(registry, id("gym-a"))).toBeNull();
    expect(operator.calls).toEqual([]);
  });

  it("leaves a client that stopped part-way paused and unserved, and a re-run finishes it", async () => {
    operator.throwOn = "gym-a";
    await expect(addClient(ctx(), { id: "gym-a" })).rejects.toThrow(/connection lost/);
    expect(await readClient(registry, id("gym-a"))).toMatchObject({
      status: "paused",
      schemaVersion: null,
    });
    expect((await readRegistry(registry)).clients.get(id("gym-a"))?.status).toBe("paused");
    expect(await addClient(ctx(), { id: "gym-a" })).toBe(0);
    expect(await readClient(registry, id("gym-a"))).toMatchObject({
      status: "active",
      schemaVersion: 3,
    });
    expect(await unfinishedOperation(registry, "add", "gym-a")).toBeNull();
  });

  it("keeps a client whose migration fails paused, and refuses a removed id", async () => {
    operator.failOn = { client: "gym-a", migration: "0002_m.sql" };
    await expect(addClient(ctx(), { id: "gym-a" })).rejects.toThrow(/stays paused/);
    expect((await readClient(registry, id("gym-a")))?.status).toBe("paused");
    await addClient(ctx(), { id: "gym-a" });
    await removeClient(ctx({ yes: true }), "gym-a");
    await expect(addClient(ctx(), { id: "gym-a" })).rejects.toThrow(/never used again/);
  });

  it("can store a client's Stripe keys as given secrets, sealed, never printed", async () => {
    await addClient(ctx(), { id: "gym-a" });
    await setSecret(ctx(), "gym-a", "STRIPE_SECRET_KEY", "sk_live_never_printed_123");
    const row = await registry
      .prepare(
        "SELECT kind FROM registry_secrets WHERE client = 'gym-a' AND name = 'STRIPE_SECRET_KEY'",
      )
      .first<{ kind: string }>();
    expect(row?.kind).toBe("given");
    // Replacing it asks for the client's id first.
    await expect(
      setSecret(ctx(), "gym-a", "STRIPE_SECRET_KEY", "sk_live_other_456"),
    ).rejects.toThrow(/pass --yes/);
    await expect(setSecret(ctx(), "gym-a", "BETTER_AUTH_SECRET", "x".repeat(20))).rejects.toThrow(
      /derived/,
    );
    expect(out.lines.join("\n")).not.toContain("sk_live");
  });
});

describe("one operator's command at a time (review of #526, S1)", () => {
  /** Opens the operator as `cos` does: each open sets a new token, which cuts off the last one. */
  function rotatingOpener(target: FakeOperator) {
    let current = 0;
    let opens = 0;
    return {
      opens: () => opens,
      open: async () => {
        opens += 1;
        current += 1;
        const mine = current;
        const live = () => {
          if (mine !== current) throw new Error("401: not the operator");
        };
        return {
          op: async <T>(action: string, body?: Record<string, unknown>) => {
            live();
            return target.op<T>(action, body);
          },
          putFile: async (client: string, key: string, bytes: Uint8Array) => {
            live();
            return target.putFile(client, key, bytes);
          },
          getExport: async (path: string) => {
            live();
            return target.getExport(path);
          },
          close: async () => {
            current += 1;
          },
        };
      },
    };
  }

  it("leaves the Worker to the run that took the session over: the older run's close does not cut it off (review of #526, N1)", async () => {
    const opener = rotatingOpener(operator);
    const a = lazyOperator(registry, opener.open, { command: "client export" });
    await a.op("health");
    const b = lazyOperator(registry, opener.open, { command: "client remove", takeOver: true });
    await b.op("health");
    // A is refused now, and closing it changes nothing of B's.
    await expect(a.op("health")).rejects.toThrow(/holds the operator's Worker/);
    await a.close();
    await expect(b.op("health")).resolves.toBeTruthy();
    // And B, having taken it over once, never takes it from a later command.
    await b.close();
    const c = lazyOperator(registry, opener.open, { command: "client add" });
    await c.op("health");
    await expect(b.op("health")).rejects.toThrow(/holds the operator's Worker/);
    await c.close();
  });

  it("keeps a live run's session from lapsing, however long it goes between calls (N1)", async () => {
    const opener = rotatingOpener(operator);
    let clock = 0;
    const a = lazyOperator(registry, opener.open, {
      command: "fleet upgrade live",
      now: () => clock,
      heartbeatMs: 5,
    });
    await a.op("health");
    // 20 minutes later, A still alive (a long upload, a long migration): its heartbeat renews.
    clock = 20 * 60_000;
    await new Promise((resolve) => setTimeout(resolve, 40));
    // 40 minutes in: past A's first 30, but not past its renewal.
    clock = 40 * 60_000;
    const late = lazyOperator(registry, opener.open, { command: "client add", now: () => clock });
    await expect(late.op("health")).rejects.toThrow(/holds the operator's Worker/);
    await expect(a.op("health")).resolves.toBeTruthy();
    await a.close();
  });

  it("waits for a heartbeat in flight when it closes, so the session row does not come back (review of #530, R4)", async () => {
    const opener = rotatingOpener(operator);
    // A slow registry: each renewal of the session takes 60 ms to land.
    const slow = {
      ...registry,
      prepare: (sql: string) => {
        const inner = registry.prepare(sql);
        if (!sql.includes("INSERT INTO registry_operator_session")) return inner;
        return {
          ...inner,
          bind: (...values: unknown[]) => {
            const bound = inner.bind(...values);
            return {
              ...bound,
              run: async () => {
                await new Promise((resolve) => setTimeout(resolve, 60));
                return bound.run();
              },
            };
          },
        };
      },
    } as unknown as RegistryStatements;
    const a = lazyOperator(slow, opener.open, { command: "client export", heartbeatMs: 10 });
    await a.op("health");
    // A heartbeat is now sent and not yet landed.
    await new Promise((resolve) => setTimeout(resolve, 20));
    await a.close();
    await new Promise((resolve) => setTimeout(resolve, 120));
    const row = await registry
      .prepare("SELECT holder FROM registry_operator_session WHERE id = 'operator'")
      .first();
    expect(row).toBeNull();
    // The next command takes it without --take-over.
    const next = lazyOperator(registry, opener.open, { command: "client add" });
    await expect(next.op("health")).resolves.toBeTruthy();
    await next.close();
  });

  it("takes over a session a killed command left only when its time ran out, or deliberately", async () => {
    const opener = rotatingOpener(operator);
    const killed = lazyOperator(registry, opener.open, { command: "client export", now: () => 0 });
    await killed.op("health");
    // Still held: refused.
    const early = lazyOperator(registry, opener.open, { command: "client add", now: () => 1_000 });
    await expect(early.op("health")).rejects.toThrow(/until/);
    // Its time ran out: taken.
    const late = lazyOperator(registry, opener.open, {
      command: "client add",
      now: () => 31 * 60_000,
    });
    await late.op("health");
    // Taken over deliberately, however recent.
    const over = lazyOperator(registry, opener.open, {
      command: "client remove",
      now: () => 31 * 60_000 + 1,
      takeOver: true,
    });
    await over.op("health");
    expect(opener.opens()).toBe(3);
  });
});

describe("export and import carry no workspace of their own (stage 68 step 3)", () => {
  it("exports no workspace, its source being rows of the database, and refuses an older export that carries one", async () => {
    await addClient(ctx(), { id: "gym-a" });
    const actions: string[] = [];
    operator.onOp = async (action) => {
      actions.push(action);
    };
    const dir = join(mkdtempSync(join(tmpdir(), "s68s3-")), "export");
    expect(await exportClient(ctx(), { id: "gym-a", out: dir })).toBe(0);
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    expect(manifest.workspace).toBeUndefined();
    expect(actions.filter((a) => a.includes("workspace"))).toEqual([]);
    expect(await importClient(ctx(), { id: "gym-b", from: dir })).toBe(0);
    expect(actions.filter((a) => a.includes("workspace"))).toEqual([]);

    // An export made between stage 87 step 11 and this step: its git repositories as files.
    manifest.workspace = { files: [], flags: { ejected: {}, dirty: {} } };
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(manifest));
    await expect(importClient(ctx(), { id: "gym-c", from: dir })).rejects.toThrow(
      /carries an extension workspace of git repositories/,
    );
  });
});

describe("export, import and remove (criterion 13)", () => {
  it("exports a client with its files and secrets, and imports it as a new client with every count and file hash the same", async () => {
    await addClient(ctx(), { id: "gym-a" });
    operator.db("gym-a").rows = { core_person: 12, core_settings: 3 };
    operator.files.set("gym-a/media/one.jpg", new Uint8Array([1, 2, 3]));
    operator.files.set("gym-a/media/two.pdf", new Uint8Array([4, 5]));
    operator.secrets["gym-a"] = { BETTER_AUTH_SECRET: "derived-staff-secret-value-0123456789" };
    const dir = join(mkdtempSync(join(tmpdir(), "s66s7-")), "export");
    expect(await exportClient(ctx(), { id: "gym-a", out: dir })).toBe(0);
    expect(await readClient(registry, id("gym-a"))).toMatchObject({ status: "active" });
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    expect(manifest.database.counts).toEqual({ core_person: 12, core_settings: 3 });
    expect(manifest.files.map((f: { key: string }) => f.key)).toEqual([
      "media/one.jpg",
      "media/two.pdf",
    ]);
    expect(statSync(join(dir, "secrets.json")).mode & 0o777).toBe(0o600);
    // No key material in what was printed.
    expect(out.lines.join("\n")).not.toContain("derived-staff-secret-value");

    // Its records name two videos: one already its own (`<environment>:<client>`, step 5's
    // creator), one this account's Stream does not hold. Both are fine; nothing is re-stamped.
    const held = "a".repeat(32);
    const elsewhere = "b".repeat(32);
    operator.mediaVideos["gym-b"] = [held, elsewhere];
    const videos = {
      creatorOf: async (uid: string) => (uid === held ? "live:gym-b" : undefined),
    };
    expect(await importClient(ctx({ videos }), { id: "gym-b", from: dir })).toBe(0);
    expect(out.lines.join("\n")).toContain("1 already live:gym-b's");
    expect(out.lines.join("\n")).toContain(`1 not in this account's Stream`);
    expect(await readClient(registry, id("gym-b"))).toMatchObject({
      status: "active",
      imported: true,
      schemaVersion: 3,
    });
    expect(operator.db("gym-b").rows).toEqual(operator.db("gym-a").rows);
    expect(operator.files.get("gym-b/media/one.jpg")).toEqual(new Uint8Array([1, 2, 3]));
    const imported = await registry
      .prepare("SELECT name, kind FROM registry_secrets WHERE client = 'gym-b'")
      .all<{ name: string; kind: string }>();
    expect(imported.results).toEqual([{ name: "BETTER_AUTH_SECRET", kind: "imported" }]);
    expect(operator.calls).toContain("requeue-embeddings gym-b");
    // An import over an existing client is refused.
    await expect(importClient(ctx(), { id: "gym-b", from: dir })).rejects.toThrow(
      /already a client/,
    );
  });

  it("re-stamps no video: one that is not already the importing client's refuses the import (review of #552)", async () => {
    // gym-a's video, stamped as its own; an unstamped one; a crafted export for gym-b names them.
    await addClient(ctx(), { id: "gym-a" });
    const theirs = "c".repeat(32);
    const unstamped = "d".repeat(32);
    const creators = new Map<string, string | null>([
      [theirs, "live:gym-a"],
      [unstamped, null],
    ]);
    const reads: string[] = [];
    const videos = {
      creatorOf: async (uid: string) => {
        reads.push(uid);
        return creators.has(uid) ? creators.get(uid) : undefined;
      },
    };
    const dir = join(mkdtempSync(join(tmpdir(), "s66-ms1-")), "export");
    await exportClient(ctx(), { id: "gym-a", out: dir });
    for (const [client, named, said] of [
      ["gym-b", [theirs], `${theirs} \\(live:gym-a\\)`],
      ["gym-c", [unstamped], `${unstamped} \\(no creator\\)`],
    ] as const) {
      operator.mediaVideos[client] = [...named];
      await expect(importClient(ctx({ videos }), { id: client, from: dir })).rejects.toThrow(
        new RegExp(
          `not ${client}'s: ${said}.*moving a client's videos between deployments is not built yet`,
        ),
      );
      // Never served, and the videos as they were.
      expect(await readClient(registry, id(client))).toMatchObject({ status: "paused" });
    }
    expect(creators.get(theirs)).toBe("live:gym-a");
    expect(creators.get(unstamped)).toBeNull();
    // A read that fails refuses too.
    operator.mediaVideos["gym-d"] = [theirs];
    const failing = { creatorOf: async () => Promise.reject(new Error("Stream answered 500")) };
    await expect(
      importClient(ctx({ videos: failing }), { id: "gym-d", from: dir }),
    ).rejects.toThrow(/could not be read: Stream answered 500/);
  });

  it("refuses a database part that is not what was exported, before writing anything", async () => {
    await addClient(ctx(), { id: "gym-a" });
    const dir = join(mkdtempSync(join(tmpdir(), "s66s7-")), "export");
    await exportClient(ctx(), { id: "gym-a", out: dir });
    const part = join(dir, "database", "000000.json");
    writeFileSync(part, readFileSync(part, "utf8").replace("applied", "applieD"));
    await expect(importClient(ctx(), { id: "gym-b", from: dir })).rejects.toThrow(
      /database\/000000.json is not what was exported/,
    );
    expect(await readClient(registry, id("gym-b"))).toBeNull();
  });

  it("refuses an export whose staff secret is too weak to sign sessions, before writing anything (S5)", async () => {
    await addClient(ctx(), { id: "gym-a" });
    operator.secrets["gym-a"] = { BETTER_AUTH_SECRET: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" };
    const dir = join(mkdtempSync(join(tmpdir(), "s66s7-")), "export");
    await exportClient(ctx(), { id: "gym-a", out: dir });
    await expect(importClient(ctx(), { id: "gym-b", from: dir })).rejects.toThrow(/too weak/);
    expect(await readClient(registry, id("gym-b"))).toBeNull();
  });

  it("refuses an export folder that was changed after it was made, before writing anything", async () => {
    await addClient(ctx(), { id: "gym-a" });
    operator.files.set("gym-a/a.txt", new Uint8Array([1]));
    const dir = join(mkdtempSync(join(tmpdir(), "s66s7-")), "export");
    await exportClient(ctx(), { id: "gym-a", out: dir });
    writeFileSync(join(dir, "files", "a.txt"), "changed");
    await expect(importClient(ctx(), { id: "gym-b", from: dir })).rejects.toThrow(
      /not what was exported/,
    );
    expect(await readClient(registry, id("gym-b"))).toBeNull();
  });

  it("removes a client only once its id is typed, after an export kept 90 days, and keeps the id for good", async () => {
    await addClient(ctx(), { id: "gym-a" });
    await addClient(ctx(), { id: "gym-b" });
    operator.files.set("gym-a/x", new Uint8Array([1]));
    operator.files.set("gym-b/x", new Uint8Array([2]));
    // Not confirmed: nothing changes.
    await expect(removeClient(ctx(), "gym-a")).rejects.toThrow(/pass --yes/);
    await expect(removeClient(ctx({ io: testIo(["gym-b"], true).io }), "gym-a")).rejects.toThrow(
      /Not confirmed/,
    );
    expect(await readClient(registry, id("gym-a"))).not.toBeNull();
    expect(operator.calls.some((c) => c.startsWith("export"))).toBe(false);
    // Typed: exported, erased, its stores emptied, its rows gone and its id kept.
    expect(await removeClient(ctx({ io: testIo(["gym-a"], true).io }), "gym-a")).toBe(0);
    expect(
      [...operator.exports.keys()].some(
        (k) => k.startsWith("gym-a/") && k.endsWith("manifest.json"),
      ),
    ).toBe(true);
    expect(operator.db("gym-a").erased).toBe(true);
    expect(operator.files.has("gym-a/x")).toBe(false);
    expect(operator.files.has("gym-b/x")).toBe(true);
    expect(await readClient(registry, id("gym-a"))).toBeNull();
    expect(await wasRemoved(registry, "gym-a")).toBe(true);
    expect(await readClient(registry, id("gym-b"))).toMatchObject({ status: "active" });
  });

  it("carries a removal a crash stopped to its end on the re-run, the client served nowhere meanwhile", async () => {
    await addClient(ctx(), { id: "gym-a" });
    operator.files.set("gym-a/x", new Uint8Array([1]));
    const real = operator.op.bind(operator);
    let failed = false;
    operator.op = async <T>(action: string, body?: Record<string, unknown>) => {
      if (action === "files-delete-page" && !failed) {
        failed = true;
        throw new Error("connection lost");
      }
      return real<T>(action, body);
    };
    await expect(removeClient(ctx({ yes: true }), "gym-a")).rejects.toThrow(/connection lost/);
    expect((await readClient(registry, id("gym-a")))?.status).toBe("moving");
    expect(await removeClient(ctx({ yes: true }), "gym-a")).toBe(0);
    expect(await wasRemoved(registry, "gym-a")).toBe(true);
    expect(operator.files.size).toBe(0);
  });
});

describe("an export installed in another account (criterion 13)", () => {
  it("is refused for now, before anything is made: no single-client import on Postgres yet (stage 67 step 14)", async () => {
    const { buildFixtureRelease } = await import("@composable-os/release/testing");
    const { runIn, startWorld } = await import("./world.ts");
    const world = await startWorld();
    try {
      await world.github.publish(await buildFixtureRelease({ version: "1.0.0" }));
      const dir = mkdtempSync(join(tmpdir(), "s66s7-export-"));
      const { code, output } = await runIn(world, "install", "--yes", "--import", dir);
      expect(code).toBe(1);
      expect(output).toContain("--import is not available yet");
      expect(world.cf.hyperdrive.size).toBe(0);
      expect(world.cf.scripts.size).toBe(0);
    } finally {
      world.server.close();
    }
  });
});

describe("a client's product and additions, checked and carried (stage 81 step 3; re-review of #553)", () => {
  /** The release's catalogue as its client kit gives it: every pack the fixture and fixture-b run. */
  const packs = {
    carried: [
      ...new Set([
        ...(productById("fixture")?.packs ?? []),
        ...(productById("fixture-b")?.packs ?? []),
        "offers",
        "shop",
      ]),
    ],
    requires: { courses: ["programs", "content"], offers: ["memberships"] },
    // Its products.json (stage 92 Part B): what a client's product is checked against.
    products: releasedProducts(),
  };
  const settingOf = async (client: string, name: string) =>
    (
      await registry
        .prepare("SELECT value FROM registry_settings WHERE client = ? AND name = ?")
        .bind(client, name)
        .first<{ value: string }>()
    )?.value;

  it("needs a product, refuses an addition the release does not carry, the product has, or that lacks what it requires", async () => {
    const none = addClientCommand(ctx({ packs }), { id: "gym-a", settings: {} });
    await expect(none).rejects.toThrow(/--product <id> is required/);
    const typo = addClientCommand(ctx({ packs }), {
      id: "gym-a",
      settings: { COS_PRODUCT: "fixture", COS_ADDITIONS: "ofers" },
    });
    await expect(typo).rejects.toThrow(
      /COS_ADDITIONS names ofers, which this release does not carry/,
    );
    const had = addClientCommand(ctx({ packs }), {
      id: "gym-a",
      settings: { COS_PRODUCT: "fixture", COS_ADDITIONS: "bookings" },
    });
    await expect(had).rejects.toThrow(
      /COS_ADDITIONS names bookings, which the product already has/,
    );
    const lacking = addClientCommand(ctx({ packs }), {
      id: "gym-a",
      settings: { COS_PRODUCT: "fixture-b", COS_ADDITIONS: "offers" },
    });
    await expect(lacking).rejects.toThrow(/COS_ADDITIONS lacks memberships/);
    // A pack list by hand is refused: a client's packs are derived.
    await expect(
      addClientCommand(ctx({ packs }), {
        id: "gym-a",
        settings: { COS_PRODUCT: "fixture", COS_PACKS: "ticketing" },
      }),
    ).rejects.toThrow(/COS_PACKS is not set this way/);
    expect(await readClient(registry, id("gym-a"))).toBeNull();
    expect(
      await addClientCommand(ctx({ packs }), {
        id: "gym-a",
        settings: { COS_PRODUCT: "fixture", COS_ADDITIONS: "shop" },
      }),
    ).toBe(0);
    expect(await settingOf("gym-a", "COS_PRODUCT")).toBe("fixture");
    expect(await settingOf("gym-a", "COS_ADDITIONS")).toBe("shop");
    expect(await settingOf("gym-a", "COS_PACKS")).toBeUndefined();
  });

  it("goes with an export and comes in with an import; an older export names its product, its other packs becoming additions", async () => {
    await addClientCommand(ctx({ packs }), {
      id: "gym-a",
      settings: { COS_PRODUCT: "fixture", COS_ADDITIONS: "shop" },
    });
    const dir = join(mkdtempSync(join(tmpdir(), "s66s7-")), "export");
    await exportClient(ctx(), { id: "gym-a", out: dir });
    const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
    expect(manifest.product).toBe("fixture");
    expect(manifest.additions).toBe("shop");
    expect(manifest.packs).toBe([...(productById("fixture")?.packs ?? []), "shop"].join(","));
    expect(await importClient(ctx({ packs }), { id: "gym-b", from: dir })).toBe(0);
    expect(await settingOf("gym-b", "COS_PRODUCT")).toBe("fixture");
    expect(await settingOf("gym-b", "COS_ADDITIONS")).toBe("shop");
    // An export made before exports carried a product: its packs. Refused until one is named.
    const { product: _p, additions: _a, ...older } = manifest;
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(older));
    await expect(importClient(ctx({ packs }), { id: "gym-c", from: dir })).rejects.toThrow(
      /--product <id> is required.*made before an export carried its product/,
    );
    // A product with a pack the exported client lacked would add it: refused.
    writeFileSync(
      join(dir, "manifest.json"),
      JSON.stringify({ ...older, packs: "bookings,offers,memberships" }),
    );
    await expect(
      importClient(ctx({ packs }), {
        id: "gym-c",
        from: dir,
        settings: { COS_PRODUCT: "fixture" },
      }),
    ).rejects.toThrow(/the product fixture has .*which the exported client did not/);
    expect(await readClient(registry, id("gym-c"))).toBeNull();
    // Named, the packs beyond the product's become its additions.
    writeFileSync(join(dir, "manifest.json"), JSON.stringify(older));
    expect(
      await importClient(ctx({ packs }), {
        id: "gym-c",
        from: dir,
        settings: { COS_PRODUCT: "fixture" },
      }),
    ).toBe(0);
    expect(await settingOf("gym-c", "COS_PRODUCT")).toBe("fixture");
    expect(await settingOf("gym-c", "COS_ADDITIONS")).toBe("shop");
  });
});
