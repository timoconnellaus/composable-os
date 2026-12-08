// A deployment on Postgres (stage 67 step 12): the engine makes or adopts a Hyperdrive
// configuration from a connection string it never keeps, makes no D1 database, binds HYPERDRIVE,
// places the Workers beside the database, makes the database ready before any Worker takes
// traffic, and upgrades with no bookmark: a backup confirmed first, the previous Workers again on
// a failure.
import { describe, expect, it } from "vitest";
import {
  BACKUP_NEEDED,
  CloudflareClient,
  ConnectionStringError,
  connectionStringSecrets,
  type DeploymentState,
  type FleetDeployInput,
  installRelease,
  openBundle,
  parseConnectionString,
  placementFor,
  regionOf,
  runRollback,
  runUpdate,
} from "../src/index.ts";
import {
  buildFixtureRelease,
  FakeCloudflare,
  FIXTURE_POSTGRES,
  memoryDeployment,
} from "../src/testing/index.ts";
import { nodeSqliteEngine } from "../src/testing/node-sqlite.ts";

const ACCOUNT = "acc0000000000000000000000000test";
const PASSWORD = "Sup3r-Secret-Pa55word-zq81";
const URL_ = `postgres://owner:${PASSWORD}@ep-quiet-sun-123456.ap-southeast-2.aws.neon.tech/cos?sslmode=require`;

function state(over: Partial<DeploymentState> = {}): DeploymentState {
  return {
    version: "1.0.0",
    accountId: ACCOUNT,
    hostname: "demo-app.example.workers.dev",
    hostnameMode: "workers.dev",
    identityProvider: "better-auth",
    channel: "stable",
    gatekeepers: [],
    workerNames: {},
    vars: {},
    resources: {},
    ...over,
  };
}

function setup() {
  const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT, sql: nodeSqliteEngine });
  const api = new CloudflareClient({
    token: "t",
    apiBase: "https://cf.test/client/v4",
    fetch: cf.fetch,
  });
  return { cf, api };
}

type Binding = { type: string; name: string } & Record<string, unknown>;
const liveMetadata = (cf: FakeCloudflare, script: string) => {
  const s = cf.scripts.get(script);
  return (s?.versions.find((v) => v.id === s.current) ?? s?.versions.at(-1))?.metadata ?? {};
};
const bindingsOf = (cf: FakeCloudflare, script: string) =>
  (liveMetadata(cf, script).bindings ?? []) as Binding[];

/** Everything a deployment shows of itself, but where the password is meant to be kept. */
function everythingShown(cf: FakeCloudflare, logs: string[], kept: unknown[]) {
  const scripts = [...cf.scripts.values()].map((s) => s.versions.map((v) => v.metadata));
  const { hyperdrive: _where, ...rest } = cf as unknown as Record<string, unknown>;
  return JSON.stringify({
    logs,
    kept,
    scripts,
    calls: cf.calls,
    d1: [...cf.d1.keys()],
    rest: Object.keys(rest),
  });
}

async function release(version: string, extra: Record<string, string> = {}) {
  const built = await buildFixtureRelease({ version, postgres: { ...FIXTURE_POSTGRES, ...extra } });
  return openBundle(built.bundle);
}

describe("the connection string", () => {
  it("is parsed into Hyperdrive's origin, and refused without naming it", () => {
    expect(parseConnectionString(URL_)).toEqual({
      scheme: "postgres",
      host: "ep-quiet-sun-123456.ap-southeast-2.aws.neon.tech",
      port: 5432,
      database: "cos",
      user: "owner",
      password: PASSWORD,
    });
    for (const bad of [
      "mysql://a:b@h/d",
      "postgres://a@h/d",
      "postgres://a:b@h/",
      "nonsense",
      "postgres://owner:Short-7@h/d",
    ]) {
      const error = (() => {
        try {
          parseConnectionString(bad);
        } catch (e) {
          return e as Error;
        }
      })();
      expect(error).toBeInstanceOf(ConnectionStringError);
      expect(error?.message).not.toContain(bad);
    }
    expect(() => parseConnectionString("postgres://owner:Short-7@h/d")).toThrow(
      /shorter than 8 characters/,
    );
    expect(connectionStringSecrets(URL_)).toEqual(expect.arrayContaining([URL_, PASSWORD]));
  });

  it("places the Workers in the database's region, or by its host", () => {
    expect(regionOf("ep-x.ap-southeast-2.aws.neon.tech")).toBe("aws:ap-southeast-2");
    expect(regionOf("db.abc.eu-west-1.rds.amazonaws.com")).toBe("aws:eu-west-1");
    expect(placementFor({ host: "db.example.com", port: 6543 })).toEqual({
      host: "db.example.com:6543",
    });
    expect(placementFor({ host: "127.0.0.1", port: 54329 })).toBeUndefined();
  });
});

describe("an install on Postgres", () => {
  it("makes Hyperdrive and no D1, binds it, places the Workers, prepares before traffic, keeps no secret", async () => {
    const { cf, api } = setup();
    const bundle = await release("1.0.0");
    const database = memoryDeployment();
    const logs: string[] = [];
    let uploadsAtPrepare = -1;
    const prepare = database.prepare.bind(database);
    database.prepare = async (b, log) => {
      uploadsAtPrepare = cf.scripts.size;
      return prepare(b, log);
    };
    const result = await installRelease({
      api,
      bundle,
      state: state(),
      secrets: { "demo-app": { BETTER_AUTH_SECRET: "s".repeat(64) } },
      postgres: { origin: parseConnectionString(URL_), database },
      log: (l) => logs.push(l),
    });
    // Ready before any Worker existed, then migrated, then the state, then the Workers.
    expect(uploadsAtPrepare).toBe(0);
    expect(database.calls.slice(0, 3)).toEqual(["prepare", "migrate", "writeState"]);
    expect(cf.d1.size).toBe(0);
    expect(cf.creates.filter((c) => c.type === "d1")).toEqual([]);
    expect(cf.hyperdrive.size).toBe(1);
    const [id, config] = [...cf.hyperdrive][0] ?? [];
    expect(config?.origin).toMatchObject({
      host: "ep-quiet-sun-123456.ap-southeast-2.aws.neon.tech",
      password: PASSWORD,
    });
    expect(result.state.postgres).toEqual({
      hyperdrive: { id, name: config?.name },
      schema: "host",
      placement: { region: "aws:ap-southeast-2" },
    });
    expect(database.state?.postgres?.hyperdrive.id).toBe(id);
    for (const worker of ["demo-app", "demo-runner"]) {
      const bindings = bindingsOf(cf, worker);
      expect(bindings.find((b) => b.name === "HYPERDRIVE")).toEqual({
        type: "hyperdrive",
        name: "HYPERDRIVE",
        id,
      });
      expect(bindings.find((b) => b.name === "COS_DATABASE")).toMatchObject({ text: "postgres" });
      expect(bindings.find((b) => b.name === "COS_SCHEMA")).toMatchObject({ text: "host" });
      expect(bindings.some((b) => b.type === "d1")).toBe(false);
      expect(liveMetadata(cf, worker).placement).toEqual({ region: "aws:ap-southeast-2" });
    }
    const shown = everythingShown(cf, logs, [result.state, database.state]);
    expect(shown).not.toContain(PASSWORD);
    expect(shown).not.toContain("owner:");
    expect(shown).not.toContain("ep-quiet-sun");
  });

  it("adopts the configuration of a second run by name, pointed at the new password", async () => {
    const { cf, api } = setup();
    const bundle = await release("1.0.0");
    const run = (url: string) =>
      installRelease({
        api,
        bundle,
        state: state(),
        secrets: { "demo-app": { BETTER_AUTH_SECRET: "s".repeat(64) } },
        postgres: { origin: parseConnectionString(url), database: memoryDeployment() },
      });
    const first = await run(URL_);
    const second = await run(URL_.replace(PASSWORD, "rotated-Pa55word-77"));
    expect(cf.hyperdrive.size).toBe(1);
    expect(second.state.postgres?.hyperdrive.id).toBe(first.state.postgres?.hyperdrive.id);
    expect([...cf.hyperdrive.values()][0]?.origin.password).toBe("rotated-Pa55word-77");
  });

  it("refuses a release with no Postgres files before anything is made", async () => {
    const { cf, api } = setup();
    const bundle = await openBundle((await buildFixtureRelease({ version: "1.0.0" })).bundle);
    await expect(
      installRelease({
        api,
        bundle,
        state: state(),
        secrets: {},
        postgres: { origin: parseConnectionString(URL_), database: memoryDeployment() },
      }),
    ).rejects.toThrow(/no Postgres baseline/);
    expect(cf.hyperdrive.size + cf.scripts.size + cf.d1.size).toBe(0);
  });
});

describe("a fleet on Postgres", () => {
  it("binds HYPERDRIVE and COS_REGISTRY, with no REGISTRY database", async () => {
    const { cf, api } = setup();
    const built = await buildFixtureRelease({
      version: "1.0.0",
      fleet: true,
      postgres: FIXTURE_POSTGRES,
    });
    const keys: FleetDeployInput = {
      keys: {
        rootKey: "root-key-root-key-root-key-root-key-root-ke",
        secretsPrivateKey: "secrets-key-secrets-key-secrets-key-secret",
        bindingKey: "binding-key-binding-key-binding-key-bindin",
        propsKey: "props-key-props-key-props-key-props-key-pro",
      },
      props: {
        clientDbApp: { caller: "a", proof: "p" },
        clientDbRunner: { caller: "r", proof: "p" },
        runnerCaller: { caller: "a", proof: "p" },
        operatorCaller: { caller: "o", proof: "p" },
      },
    };
    const database = memoryDeployment();
    const result = await installRelease({
      api,
      bundle: await openBundle(built.bundle),
      state: state({
        fleet: {
          environment: "live",
          callbackHostname: "callback.fleet.example",
          domain: "fleet.example",
          secretsPublicKey: "k",
        },
      }),
      secrets: { "demo-app": { BETTER_AUTH_SECRET: "s".repeat(64) } },
      fleet: keys,
      postgres: { origin: parseConnectionString(URL_), database },
    });
    expect(result.state.postgres?.schema).toBeUndefined();
    expect(cf.d1.size).toBe(0);
    for (const worker of ["demo-app", "demo-runner"]) {
      const bindings = bindingsOf(cf, worker);
      expect(bindings.find((b) => b.name === "COS_REGISTRY")).toMatchObject({ text: "postgres" });
      expect(bindings.some((b) => b.name === "REGISTRY" || b.type === "d1")).toBe(false);
      expect(bindings.some((b) => b.name === "HYPERDRIVE")).toBe(true);
    }
  });
});

describe("an upgrade on Postgres", () => {
  async function installed() {
    const { cf, api } = setup();
    const database = memoryDeployment();
    const { state: s } = await installRelease({
      api,
      bundle: await release("1.0.0"),
      state: state(),
      secrets: { "demo-app": { BETTER_AUTH_SECRET: "s".repeat(64) } },
      postgres: { origin: parseConnectionString(URL_), database },
    });
    return { cf, api, database, state: s };
  }
  const base = (
    d: Awaited<ReturnType<typeof installed>>,
    target: Awaited<ReturnType<typeof release>>,
  ) => ({
    api: d.api,
    state: d.state,
    databaseId: "",
    target,
    previous: () => release("1.0.0"),
    migrations: { applied: async () => [], apply: async () => {} },
    database: d.database,
    smoke: async () => {},
  });

  it("refuses to start without the backup confirmed", async () => {
    const d = await installed();
    const target = await release("1.1.0", { "migrations/1900_x.sql": "SELECT 1;" });
    await expect(runUpdate(base(d, target))).rejects.toThrow(BACKUP_NEEDED);
    expect(d.database.applied).not.toContain("1900_x.sql");
  });

  it("migrates, switches and records the state, with no bookmark", async () => {
    const d = await installed();
    const target = await release("1.1.0", { "migrations/1900_x.sql": "SELECT 1;" });
    const outcome = await runUpdate({ ...base(d, target), backupTaken: true });
    expect(outcome).toMatchObject({
      status: "succeeded",
      bookmark: null,
      migrations: ["1900_x.sql"],
    });
    expect(d.database.state?.version).toBe("1.1.0");
    expect(d.cf.calls.some((c) => c.path.includes("time_travel"))).toBe(false);
  });

  it("a failed migration changes nothing; a failed smoke check redeploys the previous Workers", async () => {
    const d = await installed();
    const target = await release("1.1.0", { "migrations/1900_x.sql": "SELECT 1;" });
    d.database.failNextMigrate = "relation does not exist";
    const failed = await runUpdate({ ...base(d, target), backupTaken: true });
    expect(failed.status).toBe("rolled_back");
    expect(failed.databaseNote).toMatch(/as it was/);
    expect(d.database.state?.version).toBe("1.0.0");

    const smoked = await runUpdate({
      ...base(d, target),
      backupTaken: true,
      smoke: async () => {
        throw new Error("unhealthy");
      },
    });
    expect(smoked.status).toBe("rolled_back");
    expect(smoked.databaseNote).toMatch(/keeps this update's migrations \(1900_x.sql\)/);
    expect(JSON.stringify(liveMetadata(d.cf, "demo-app").annotations)).toContain("1.0.0");
  });

  it("a rollback restores no data, and needs the restore confirmed after migrations", async () => {
    const d = await installed();
    const previous = await release("1.0.0");
    const input = {
      api: d.api,
      state: { ...d.state, version: "1.1.0" },
      databaseId: "",
      previous,
      bookmark: null,
      database: d.database,
    };
    await expect(runRollback({ ...input, updateMigrations: ["1900_x.sql"] })).rejects.toThrow(
      /Restore the database/,
    );
    const done = await runRollback({
      ...input,
      updateMigrations: ["1900_x.sql"],
      databaseRestored: true,
    });
    expect(done).toEqual({ version: "1.0.0", restoredBookmark: null });
    expect(d.database.state?.version).toBe("1.0.0");
  });
});
