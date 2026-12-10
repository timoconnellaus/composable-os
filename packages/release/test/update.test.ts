// The deploy engine and the update procedure against the fake Cloudflare API and a deployment
// database in memory: switching Workers together, a failing migration leaving the Workers alone, a
// failed smoke check redeploying the previous release, and preflight. (postgres.test.ts holds an
// update to its backup and Hyperdrive; postgres-database.test.ts its migrations on Postgres.)
import { describe, expect, it } from "vitest";
import {
  CloudflareClient,
  type DeploymentState,
  deployWorkers,
  installRelease,
  killSwitchControl,
  neededResources,
  openBundle,
  preflight,
  provisionResources,
  type ReleaseBundle,
  runUpdate,
} from "../src/index.ts";
import {
  buildFixtureRelease,
  FakeCloudflare,
  FIXTURE_POSTGRES,
  type MemoryDeployment,
  memoryDeployment,
  testPostgres,
} from "../src/testing/index.ts";

const ACCOUNT = "acc0000000000000000000000000test";

function stateFor(version: string, over: Partial<DeploymentState> = {}): DeploymentState {
  return {
    version,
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

/** A release carrying Postgres migrations after the baseline (`migrations/<name>` → SQL). */
async function release(version: string, migrations: Record<string, string> = {}) {
  const postgres = { ...FIXTURE_POSTGRES };
  for (const [name, sql] of Object.entries(migrations)) postgres[`migrations/${name}`] = sql;
  return openBundle((await buildFixtureRelease({ version, postgres })).bundle);
}

async function setup(version = "1.0.0", over: Partial<DeploymentState> = {}) {
  const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT });
  const api = new CloudflareClient({
    token: "t",
    apiBase: "https://cf.test/client/v4",
    fetch: cf.fetch,
  });
  const bundle = await release(version);
  const database = memoryDeployment();
  const installed = await installRelease({
    api,
    bundle,
    state: stateFor(version, over),
    secrets: { "demo-app": { BETTER_AUTH_SECRET: "x".repeat(64) } },
    postgres: testPostgres(database),
  });
  return { cf, api, bundle, state: installed.state, database };
}

function update(
  w: { api: CloudflareClient; state: DeploymentState; database: MemoryDeployment },
  target: ReleaseBundle,
  previous: ReleaseBundle,
  over: Partial<Parameters<typeof runUpdate>[0]> = {},
) {
  return runUpdate({
    api: w.api,
    state: w.state,
    database: w.database,
    backupTaken: true,
    target,
    previous: async () => previous,
    smoke: async () => {},
    ...over,
  });
}

describe("deploy engine", () => {
  it("installs every required Worker, keeps secrets and enables workers.dev for the app", async () => {
    const { cf } = await setup();
    expect([...cf.scripts.keys()].sort()).toEqual(["demo-app", "demo-runner"]);
    expect(cf.scripts.get("demo-app")?.secrets.get("BETTER_AUTH_SECRET")).toHaveLength(64);
    expect(cf.scripts.get("demo-app")?.workersDev).toBe(true);
    expect(cf.scripts.get("demo-runner")?.workersDev).toBe(false);
    expect(cf.scripts.get("demo-runner")?.migrationTag).toBe("v1");
    expect(cf.liveBinding("demo-app", "COS_ACCOUNT_ID")?.text).toBe(ACCOUNT);
    expect(cf.liveBinding("demo-runner", "APP_ORIGIN")?.text).toBe(
      "https://demo-app.example.workers.dev",
    );
  });

  it("upgrades: migrations, then all Workers switch to the new versions", async () => {
    const w = await setup();
    const target = await openBundle(
      (
        await buildFixtureRelease({
          version: "1.1.0",
          postgres: { ...FIXTURE_POSTGRES, "migrations/1900_more.sql": "SELECT 1;" },
          runnerMigrations: [{ tag: "v2", new_sqlite_classes: ["Other"] }],
        })
      ).bundle,
    );
    const steps: string[] = [];
    const outcome = await update(w, target, w.bundle, {
      onStep: (s) => {
        steps.push(s);
      },
    });
    expect(outcome.status, outcome.error).toBe("succeeded");
    expect(outcome.migrations).toEqual(["1900_more.sql"]);
    expect(steps).toEqual(["pause", "migrate", "switch", "smoke", "resume", "done"]);
    expect(w.cf.liveBinding("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.1.0");
    expect(w.cf.scripts.get("demo-runner")?.migrationTag).toBe("v2");
    expect((await w.database.readState())?.version).toBe("1.1.0");
  });

  it("updates a host installed with a client product's names, under those names (issue #155)", async () => {
    // What `cos deploy` stores for a gym's product at its first install: the release's names
    // mapped onto the client's, for Workers and resources (the deployment state's maps).
    const probe = await release("1.0.0");
    const workerNames = { "demo-app": "gym-app", "demo-runner": "gym-runner" };
    const resourceNames: Record<string, string> = {
      demo: "gym",
      ...Object.fromEntries(
        probe.manifest.resources.map((r) => [r.name, r.name.replace(/^demo-/, "gym-")]),
      ),
    };
    const w = await setup("1.0.0", {
      hostname: "gym-app.example.workers.dev",
      workerNames,
      resourceNames,
      vars: { "demo-app": { COS_PRODUCT_LABEL: "Gym" } },
    });
    const target = await release("1.1.0");
    const outcome = await update(w, target, w.bundle, {
      state: (await w.database.readState()) as DeploymentState,
    });
    expect(outcome.status, outcome.error).toBe("succeeded");
    // The new version is on the client's Workers; nothing was created under the release's names.
    expect([...w.cf.scripts.keys()].sort()).toEqual(["gym-app", "gym-runner"]);
    expect(w.cf.liveBinding("gym-app", "COS_RELEASE_VERSION")?.text).toBe("1.1.0");
    expect(w.cf.liveBinding("gym-app", "COS_PRODUCT_LABEL")?.text).toBe("Gym");
    expect([...w.cf.hyperdrive.values()].map((h) => h.name)).toEqual(["gym"]);
    const kept = await w.database.readState();
    expect(kept?.workerNames).toEqual(workerNames);
    expect(kept?.resourceNames).toMatchObject(resourceNames);
  });

  it("a failing migration changes nothing and leaves the Workers alone", async () => {
    const w = await setup();
    const live = w.cf.scripts.get("demo-app")?.current;
    const target = await release("1.1.0", { "1900_bad.sql": "SELECT no_such_function();" });
    w.database.failNextMigrate = "function no_such_function() does not exist";
    const outcome = await update(w, target, w.bundle);
    expect(outcome.status).toBe("rolled_back");
    expect(outcome.error).toMatch(/no_such_function/);
    expect(w.cf.scripts.get("demo-app")?.current).toBe(live);
    expect(w.database.applied).not.toContain("1900_bad.sql");
    expect((await w.database.readState())?.version).toBe("1.0.0");
  });

  it("a failed smoke check redeploys the previous release", async () => {
    const w = await setup();
    const target = await release("1.1.0");
    const outcome = await update(w, target, w.bundle, {
      smoke: async () => {
        throw new Error("health says no");
      },
    });
    expect(outcome.status).toBe("rolled_back");
    expect(w.cf.liveBinding("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.0.0");
    expect((await w.database.readState())?.version).toBe("1.0.0");
  });
});

describe("Stage 5 and 7a resources", () => {
  it("provisions queues, the DLQ, consumers, Workflows and the Vectorize index, idempotently", async () => {
    const { cf, api, state, bundle } = await setup();
    expect([...cf.queues.values()].map((q) => q.name).sort()).toEqual([
      "demo-automation-events",
      "demo-automation-events-dlq",
    ]);
    const events = [...cf.queues.values()].find((q) => q.name === "demo-automation-events");
    expect(events?.consumers).toEqual([
      expect.objectContaining({
        script_name: "demo-runner",
        dead_letter_queue: "demo-automation-events-dlq",
        settings: { batch_size: 100, max_retries: 5, max_wait_time_ms: 5000 },
      }),
    ]);
    expect(cf.workflows.get("demo-automation")).toEqual({
      className: "AutomationWorkflow",
      script: "demo-runner",
    });
    expect(cf.liveBinding("demo-runner", "AUTOMATION_EVENTS")?.queue_name).toBe(
      "demo-automation-events",
    );
    expect(cf.liveBinding("demo-runner", "AUTOMATION_RATE_LIMIT")).toMatchObject({
      namespace_id: "4201",
    });
    expect(cf.vectorize.get("demo-records")).toEqual({ dimensions: 384, metric: "cosine" });
    expect(cf.vectorizeMetadata.get("demo-records")).toEqual([
      { propertyName: "object", indexType: "string" },
    ]);
    // A second run changes nothing and creates no second consumer or metadata index.
    await provisionResources(api, ACCOUNT, neededResources(bundle.manifest, []));
    await deployWorkers({ api, bundle, state, secrets: {} });
    expect(cf.queues.size).toBe(2);
    expect(events?.consumers).toHaveLength(1);
    expect(cf.vectorizeMetadata.get("demo-records")).toHaveLength(1);
  });

  it("binds Workers AI and Vectorize when AI is on, without the manifest's feature tag", async () => {
    const { cf } = await setup();
    expect(cf.liveBinding("demo-runner", "AI")).toEqual({ type: "ai", name: "AI" });
    expect(cf.liveBinding("demo-runner", "VECTORIZE")).toEqual({
      type: "vectorize",
      name: "VECTORIZE",
      index_name: "demo-records",
    });
  });

  it("--ai off: no index and no AI bindings; turning it on later creates the index on update", async () => {
    const w = await setup("1.0.0", { ai: false });
    expect(w.cf.vectorize.size).toBe(0);
    expect(w.cf.liveBinding("demo-runner", "AI")).toBeUndefined();
    expect(w.cf.liveBinding("demo-runner", "VECTORIZE")).toBeUndefined();

    // Re-installed with --ai on: the next update creates the index before switching.
    const target = await release("1.1.0");
    const outcome = await update(w, target, w.bundle, { state: { ...w.state, ai: true } });
    expect(outcome.status, outcome.error).toBe("succeeded");
    expect(w.cf.vectorize.get("demo-records")).toEqual({ dimensions: 384, metric: "cosine" });
    expect(w.cf.liveBinding("demo-runner", "VECTORIZE")?.index_name).toBe("demo-records");
    expect((await w.database.readState())?.resources["VECTORIZE_NAME(demo-records)"]).toBe(
      "demo-records",
    );
  });
});

describe("pausing automations with the kill switch", () => {
  it("is on while migrations run and off again after the smoke check", async () => {
    const w = await setup();
    const target = await release("1.1.0");
    const seen: Record<string, unknown> = {};
    const outcome = await update(w, target, w.bundle, {
      automations: killSwitchControl(w.database.killSwitch()),
      smoke: async () => {
        seen.smoke = w.database.killSwitchOn;
      },
      onStep: async (step) => {
        if (step === "migrate" || step === "switch") seen[step] = w.database.killSwitchOn;
      },
    });
    expect(outcome.status, outcome.error).toBe("succeeded");
    expect(seen).toEqual({ migrate: true, switch: true, smoke: true });
    expect(w.database.killSwitchOn).toBe(false);
  });

  it("is resumed after a rollback, and left on if an admin had it on before", async () => {
    const w = await setup();
    const failing = await release("1.1.0", { "1900_bad.sql": "SELECT no_such_function();" });
    const run = () => {
      w.database.failNextMigrate = "function no_such_function() does not exist";
      return update(w, failing, w.bundle, {
        automations: killSwitchControl(w.database.killSwitch()),
      });
    };
    expect((await run()).status).toBe("rolled_back");
    expect(w.database.killSwitchOn).toBe(false);

    await w.database.killSwitch().write(true);
    expect((await run()).status).toBe("rolled_back");
    expect(w.database.killSwitchOn).toBe(true);
  });
});

describe("preflight", () => {
  it("blocks an update that would break an active runtime extension, and says why", async () => {
    const current = (await buildFixtureRelease({ version: "1.0.0" })).manifest;
    const target = (
      await buildFixtureRelease({ version: "2.0.0", contract: { version: 2, supported: [2] } })
    ).manifest;
    const result = preflight({
      currentVersion: "1.0.0",
      current,
      target,
      appliedMigrations: current.migrations.map((m) => m.name),
      extensions: [
        { id: "deals", source: "shipped", status: "active", contractVersion: 1 },
        { id: "scoring", source: "runtime", status: "active", contractVersion: 1 },
      ],
      installedGatekeepers: [],
    });
    expect(result.ok).toBe(false);
    expect(result.blockers).toHaveLength(1);
    expect(result.blockers[0]?.code).toBe("extension_incompatible");
    expect(result.blockers[0]?.message).toMatch(/"scoring".*contract 1.*contracts 2/);
  });

  it("lists migrations, gatekeeper changes and new secrets", async () => {
    const current = (await buildFixtureRelease({ version: "1.0.0" })).manifest;
    const target = (
      await buildFixtureRelease({
        version: "1.1.0",
        migrations: [["0161_x.sql", "SELECT 1;"]],
        gatekeeperRevision: 2,
        appSecrets: [{ name: "NEW_KEY", required: true, source: "user" }],
      })
    ).manifest;
    const result = preflight({
      currentVersion: "1.0.0",
      current,
      target,
      appliedMigrations: current.migrations.map((m) => m.name),
      extensions: [],
      installedGatekeepers: ["demo-gatekeeper-test"],
      secretsSet: { "demo-app": ["BETTER_AUTH_SECRET"], "demo-gatekeeper-test": ["CLIENT_SECRET"] },
    });
    expect(result.migrations).toEqual(["0161_x.sql"]);
    expect(result.gatekeepers.changed).toEqual(["demo-gatekeeper-test"]);
    expect(result.secrets).toContainEqual({
      worker: "demo-app",
      name: "NEW_KEY",
      required: true,
      set: false,
    });
    expect(result.blockers.map((b) => b.code)).toEqual(["missing_secret"]);
  });

  it("refuses a downgrade and a database newer than the release", async () => {
    const current = (await buildFixtureRelease({ version: "1.1.0" })).manifest;
    const target = (await buildFixtureRelease({ version: "1.0.0" })).manifest;
    const result = preflight({
      currentVersion: "1.1.0",
      current,
      target,
      appliedMigrations: [...current.migrations.map((m) => m.name), "0170_future.sql"],
      extensions: [],
      installedGatekeepers: [],
    });
    expect(result.blockers.map((b) => b.code).sort()).toEqual(["database_newer", "not_newer"]);
  });

  it("warns that an installed gatekeeper no longer ships, under its own code", async () => {
    const current = (await buildFixtureRelease({ version: "1.0.0", clientGatekeepers: true }))
      .manifest;
    const target = (await buildFixtureRelease({ version: "1.1.0" })).manifest;
    const result = preflight({
      currentVersion: "1.0.0",
      current,
      target,
      appliedMigrations: current.migrations.map((m) => m.name),
      extensions: [],
      installedGatekeepers: ["demo-gatekeeper-email-send"],
    });
    expect(result.gatekeepers.removed).toContain("demo-gatekeeper-email-send");
    expect(result.warnings.map((w) => w.code)).toEqual(["gatekeeper_removed"]);
  });
});

describe("a Workflow the new release adds (issue COS-30)", () => {
  const SYNC = { binding: "SYNC_WORKFLOW", name: "demo-sync", className: "SyncWorkflow" };
  const syncRelease = async (version: string) =>
    openBundle((await buildFixtureRelease({ version, workflows: [SYNC] })).bundle);
  const upgrade = async (
    api: CloudflareClient,
    state: DeploymentState,
    databaseId: string,
    bundle: Awaited<ReturnType<typeof openBundle>>,
  ) =>
    runUpdate({
      api,
      state,
      databaseId,
      target: await syncRelease("1.1.0"),
      previous: async () => bundle,
      migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
      smoke: async () => {},
    });

  it("on a host with a client product's names, is made and bound under the host's prefix, and recorded", async () => {
    const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT, sql: nodeSqliteEngine });
    const api = new CloudflareClient({
      token: "t",
      apiBase: "https://cf.test/client/v4",
      fetch: cf.fetch,
    });
    const bundle = await openBundle((await buildFixtureRelease({ version: "1.0.0" })).bundle);
    const resourceNames = Object.fromEntries(
      bundle.manifest.resources
        .filter((r) => r.type !== "durable_object")
        .map((r) => [r.name, r.name === "demo" ? "gym" : r.name.replace(/^demo-/, "gym-")]),
    );
    const resources = await provisionResources(
      api,
      ACCOUNT,
      neededResources(bundle.manifest, []),
      () => {},
      resourceNames,
    );
    const databaseId = resources["D1_ID(demo)"] as string;
    await applyBundleMigrations(bundle, d1ApiMigrations(api, ACCOUNT, databaseId));
    const state: DeploymentState = {
      version: "1.0.0",
      accountId: ACCOUNT,
      hostname: "gym-app.example.workers.dev",
      hostnameMode: "workers.dev",
      identityProvider: "better-auth",
      channel: "stable",
      gatekeepers: [],
      workerNames: { "demo-app": "gym-app", "demo-runner": "gym-runner" },
      resourceNames,
      vars: {},
      resources,
    };
    await writeDeploymentState(api, databaseId, state);
    await deployWorkers({
      api,
      bundle,
      state,
      secrets: { "demo-app": { BETTER_AUTH_SECRET: "x".repeat(64) } },
    });
    expect(cf.workflows.get("gym-automation")).toMatchObject({ script: "gym-runner" });

    const outcome = await upgrade(api, state, databaseId, bundle);
    expect(outcome.status).toBe("succeeded");
    expect(cf.workflows.get("gym-sync")).toEqual({
      className: "SyncWorkflow",
      script: "gym-runner",
    });
    expect(cf.workflows.has("demo-sync")).toBe(false);
    expect(cf.liveBinding("gym-runner", "SYNC_WORKFLOW")).toMatchObject({
      workflow_name: "gym-sync",
    });
    const kept = (await readDeploymentState(api, ACCOUNT, databaseId)) as DeploymentState;
    expect(kept.resourceNames).toEqual({ ...resourceNames, "demo-sync": "gym-sync" });
  });

  it("on a host that kept the release's names, is made and bound under the release's name; nothing is recorded", async () => {
    const { cf, api, state, databaseId, bundle } = await setup();
    const outcome = await upgrade(api, state, databaseId, bundle);
    expect(outcome.status).toBe("succeeded");
    expect(cf.workflows.get("demo-sync")).toEqual({
      className: "SyncWorkflow",
      script: "demo-runner",
    });
    expect(cf.liveBinding("demo-runner", "SYNC_WORKFLOW")).toMatchObject({
      workflow_name: "demo-sync",
    });
    const kept = (await readDeploymentState(api, ACCOUNT, databaseId)) as DeploymentState;
    expect(kept.resourceNames).toBeUndefined();
  });
});
