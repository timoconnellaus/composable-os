// The deploy engine and the update procedure against the fake Cloudflare API: switching
// Workers together, a failing migration restoring the bookmark, a failed smoke check redeploying
// the previous release, and preflight.
import { describe, expect, it } from "vitest";
import {
  apiKillSwitchStore,
  applyBundleMigrations,
  CloudflareClient,
  type DeploymentState,
  d1ApiMigrations,
  deployWorkers,
  KILL_SWITCH_SETTING,
  killSwitchControl,
  neededResources,
  openBundle,
  preflight,
  provisionResources,
  readDeploymentState,
  runUpdate,
  writeDeploymentState,
} from "../src/index.ts";
import { buildFixtureRelease, FakeCloudflare } from "../src/testing/index.ts";
import { nodeSqliteEngine } from "../src/testing/node-sqlite.ts";

const ACCOUNT = "acc0000000000000000000000000test";

async function setup(version = "1.0.0") {
  const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT, sql: nodeSqliteEngine });
  const api = new CloudflareClient({
    token: "t",
    apiBase: "https://cf.test/client/v4",
    fetch: cf.fetch,
  });
  const bundle = await openBundle((await buildFixtureRelease({ version })).bundle);
  const resources = await provisionResources(api, ACCOUNT, neededResources(bundle.manifest, []));
  const databaseId = resources["D1_ID(demo)"] as string;
  await applyBundleMigrations(bundle, d1ApiMigrations(api, ACCOUNT, databaseId));
  const state: DeploymentState = {
    version,
    accountId: ACCOUNT,
    hostname: "demo-app.example.workers.dev",
    hostnameMode: "workers.dev",
    identityProvider: "better-auth",
    channel: "stable",
    gatekeepers: [],
    workerNames: {},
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
  return { cf, api, bundle, state, databaseId };
}

const rows = async (api: CloudflareClient, db: string, sql: string) =>
  (await api.queryD1(ACCOUNT, db, sql))[0]?.results ?? [];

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
    const { cf, api, state, databaseId, bundle } = await setup();
    await api.queryD1(
      ACCOUNT,
      databaseId,
      "INSERT INTO core_person (id, name) VALUES ('p1', 'Ada')",
    );
    const target = await openBundle(
      (
        await buildFixtureRelease({
          version: "1.1.0",
          migrations: [["0161_more.sql", "ALTER TABLE core_person ADD COLUMN note TEXT;"]],
          runnerMigrations: [{ tag: "v2", new_sqlite_classes: ["Other"] }],
        })
      ).bundle,
    );
    const steps: string[] = [];
    const outcome = await runUpdate({
      api,
      state,
      databaseId,
      target,
      previous: async () => bundle,
      migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
      smoke: async () => {},
      onStep: (s) => {
        steps.push(s);
      },
    });
    expect(outcome.status).toBe("succeeded");
    expect(outcome.migrations).toEqual(["0161_more.sql"]);
    expect(steps).toEqual(["pause", "bookmark", "migrate", "switch", "smoke", "resume", "done"]);
    expect(cf.liveBinding("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.1.0");
    expect(cf.scripts.get("demo-runner")?.migrationTag).toBe("v2");
    expect((await readDeploymentState(api, ACCOUNT, databaseId))?.version).toBe("1.1.0");
    expect(await rows(api, databaseId, "SELECT name FROM core_person")).toEqual([{ name: "Ada" }]);
  });

  it("updates a host installed with a client product's names, under those names (issue #155)", async () => {
    const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT, sql: nodeSqliteEngine });
    const api = new CloudflareClient({
      token: "t",
      apiBase: "https://cf.test/client/v4",
      fetch: cf.fetch,
    });
    const bundle = await openBundle((await buildFixtureRelease({ version: "1.0.0" })).bundle);
    // What `cos deploy` stores for a gym's product at its first install: the release's names
    // mapped onto the client's, for Workers and resources (the deployment state's maps).
    const workerNames = { "demo-app": "gym-app", "demo-runner": "gym-runner" };
    const resourceNames = Object.fromEntries(
      bundle.manifest.resources.map((r) => [
        r.name,
        r.name === "demo" ? "gym" : r.name.replace(/^demo-/, "gym-"),
      ]),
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
      workerNames,
      resourceNames,
      vars: { "demo-app": { COS_PRODUCT_LABEL: "Gym" } },
      resources,
    };
    await writeDeploymentState(api, databaseId, state);
    await deployWorkers({
      api,
      bundle,
      state,
      secrets: { "demo-app": { BETTER_AUTH_SECRET: "x".repeat(64) } },
    });
    const target = await openBundle((await buildFixtureRelease({ version: "1.1.0" })).bundle);
    const outcome = await runUpdate({
      api,
      state: (await readDeploymentState(api, ACCOUNT, databaseId)) as DeploymentState,
      databaseId,
      target,
      previous: async () => bundle,
      migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
      smoke: async () => {},
    });
    expect(outcome.status).toBe("succeeded");
    // The new version is on the client's Workers; nothing was created under the release's names.
    expect([...cf.scripts.keys()].sort()).toEqual(["gym-app", "gym-runner"]);
    expect(cf.liveBinding("gym-app", "COS_RELEASE_VERSION")?.text).toBe("1.1.0");
    expect(cf.liveBinding("gym-app", "COS_PRODUCT_LABEL")?.text).toBe("Gym");
    expect([...cf.d1.values()].map((d) => d.name)).toEqual(["gym"]);
    const kept = await readDeploymentState(api, ACCOUNT, databaseId);
    expect(kept?.workerNames).toEqual(workerNames);
    expect(kept?.resourceNames).toEqual(resourceNames);
  });

  it("a failing migration restores the bookmark and leaves the Workers alone", async () => {
    const { cf, api, state, databaseId, bundle } = await setup();
    await api.queryD1(
      ACCOUNT,
      databaseId,
      "INSERT INTO core_person (id, name) VALUES ('p1', 'Ada')",
    );
    const live = cf.scripts.get("demo-app")?.current;
    const target = await openBundle(
      (
        await buildFixtureRelease({
          version: "1.1.0",
          migrations: [
            ["0161_ok.sql", "DELETE FROM core_person;"],
            ["0162_bad.sql", "ALTER TABLE no_such_table ADD COLUMN x TEXT;"],
          ],
        })
      ).bundle,
    );
    const outcome = await runUpdate({
      api,
      state,
      databaseId,
      target,
      previous: async () => bundle,
      migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
      smoke: async () => {},
    });
    expect(outcome.status).toBe("rolled_back");
    expect(outcome.error).toMatch(/no_such_table/);
    expect(cf.scripts.get("demo-app")?.current).toBe(live);
    expect(await rows(api, databaseId, "SELECT name FROM core_person")).toEqual([{ name: "Ada" }]);
    expect(
      (await rows(api, databaseId, "SELECT name FROM core_migrations")).map((r) => r.name),
    ).not.toContain("0161_ok.sql");
  });

  it("a failed smoke check redeploys the previous release and restores data", async () => {
    const { cf, api, state, databaseId, bundle } = await setup();
    const target = await openBundle(
      (
        await buildFixtureRelease({
          version: "1.1.0",
          migrations: [["0161_wipe.sql", "DELETE FROM core_person;"]],
        })
      ).bundle,
    );
    await api.queryD1(
      ACCOUNT,
      databaseId,
      "INSERT INTO core_person (id, name) VALUES ('p1', 'Ada')",
    );
    const outcome = await runUpdate({
      api,
      state,
      databaseId,
      target,
      previous: async () => bundle,
      migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
      smoke: async () => {
        throw new Error("health says no");
      },
    });
    expect(outcome.status).toBe("rolled_back");
    expect(cf.liveBinding("demo-app", "COS_RELEASE_VERSION")?.text).toBe("1.0.0");
    expect(await rows(api, databaseId, "SELECT name FROM core_person")).toEqual([{ name: "Ada" }]);
    expect((await readDeploymentState(api, ACCOUNT, databaseId))?.version).toBe("1.0.0");
  });
});

describe("a resource the new release declares (the beta.25 upgrade)", () => {
  const draftRelease = async (version: string) =>
    openBundle(
      (
        await buildFixtureRelease({
          version,
          databases: [{ binding: "DRAFT_DB", name: "demo-draft" }],
        })
      ).bundle,
    );
  const draftDbs = (cf: FakeCloudflare) =>
    [...cf.d1.entries()].filter(([, d]) => d.name.endsWith("-draft"));

  it("is made once, recorded in the state and bound; a re-run after a failed one makes nothing new", async () => {
    const { cf, api, state, databaseId, bundle } = await setup();
    expect(draftDbs(cf)).toEqual([]);
    const update = (target: Awaited<ReturnType<typeof draftRelease>>, from: DeploymentState) =>
      runUpdate({
        api,
        state: from,
        databaseId,
        target,
        previous: async () => bundle,
        migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
        smoke: async () => {},
      });
    // A first run that fails after making it (the smoke check): rolled back, the database kept.
    const failed = await runUpdate({
      api,
      state,
      databaseId,
      target: await draftRelease("1.1.0"),
      previous: async () => bundle,
      migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
      smoke: async () => {
        throw new Error("health says no");
      },
    });
    expect(failed.status).toBe("rolled_back");
    expect(draftDbs(cf).map(([, d]) => d.name)).toEqual(["demo-draft"]);
    // The re-run finds it by name and makes no second one.
    const first = await update(
      await draftRelease("1.1.0"),
      (await readDeploymentState(api, ACCOUNT, databaseId)) as DeploymentState,
    );
    expect(first.status).toBe("succeeded");
    const made = draftDbs(cf);
    expect(made.map(([, d]) => d.name)).toEqual(["demo-draft"]);
    const draftId = made[0]?.[0];
    const recorded = (await readDeploymentState(api, ACCOUNT, databaseId)) as DeploymentState;
    expect(recorded.resources["D1_ID(demo-draft)"]).toBe(draftId);
    expect(recorded.resources["D1_ID(demo)"]).toBe(databaseId);
    for (const worker of ["demo-app", "demo-runner"]) {
      expect(cf.liveBinding(worker, "DRAFT_DB")).toMatchObject({ database_id: draftId });
      expect(cf.liveBinding(worker, "DB")).toMatchObject({ database_id: databaseId });
    }
    // The next upgrade has it already: nothing is made, the same database stays bound.
    const second = await update(await draftRelease("1.2.0"), recorded);
    expect(second.status).toBe("succeeded");
    expect(draftDbs(cf).map(([id]) => id)).toEqual([draftId]);
    expect(cf.d1.size).toBe(2);
    expect(cf.liveBinding("demo-app", "DRAFT_DB")).toMatchObject({ database_id: draftId });
  });

  it("on a host with a client product's names, is made under the host's names, not the release's", async () => {
    const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT, sql: nodeSqliteEngine });
    const api = new CloudflareClient({
      token: "t",
      apiBase: "https://cf.test/client/v4",
      fetch: cf.fetch,
    });
    const bundle = await openBundle((await buildFixtureRelease({ version: "1.0.0" })).bundle);
    // A staging environment's names, as `cos deploy` maps them at the first install.
    const resourceNames = Object.fromEntries(
      bundle.manifest.resources
        .filter((r) => r.type !== "durable_object")
        .map((r) => [
          r.name,
          r.name === "demo" ? "gym-staging" : r.name.replace(/^demo-/, "gym-staging-"),
        ]),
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
      hostname: "gym-staging-app.example.workers.dev",
      hostnameMode: "workers.dev",
      identityProvider: "better-auth",
      channel: "stable",
      gatekeepers: [],
      workerNames: { "demo-app": "gym-staging-app", "demo-runner": "gym-staging-runner" },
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
    const outcome = await runUpdate({
      api,
      state,
      databaseId,
      target: await draftRelease("1.1.0"),
      previous: async () => bundle,
      migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
      smoke: async () => {},
    });
    expect(outcome.status).toBe("succeeded");
    expect(draftDbs(cf).map(([, d]) => d.name)).toEqual(["gym-staging-draft"]);
    const kept = (await readDeploymentState(api, ACCOUNT, databaseId)) as DeploymentState;
    expect(kept.resourceNames).toEqual({ ...resourceNames, "demo-draft": "gym-staging-draft" });
    expect(cf.liveBinding("gym-staging-app", "DRAFT_DB")).toMatchObject({
      database_id: kept.resources["D1_ID(demo-draft)"],
    });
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
    const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT, sql: nodeSqliteEngine });
    const api = new CloudflareClient({
      token: "t",
      apiBase: "https://cf.test/client/v4",
      fetch: cf.fetch,
    });
    const bundle = await openBundle((await buildFixtureRelease({ version: "1.0.0" })).bundle);
    const needed = neededResources(bundle.manifest, [], { ai: false });
    expect(needed.some((r) => r.type === "vectorize")).toBe(false);
    const resources = await provisionResources(api, ACCOUNT, needed);
    const databaseId = resources["D1_ID(demo)"] as string;
    await applyBundleMigrations(bundle, d1ApiMigrations(api, ACCOUNT, databaseId));
    const state: DeploymentState = {
      version: "1.0.0",
      accountId: ACCOUNT,
      hostname: "demo-app.example.workers.dev",
      hostnameMode: "workers.dev",
      identityProvider: "better-auth",
      channel: "stable",
      gatekeepers: [],
      ai: false,
      workerNames: {},
      vars: {},
      resources,
    };
    await writeDeploymentState(api, databaseId, state);
    await deployWorkers({ api, bundle, state, secrets: {} });
    expect(cf.vectorize.size).toBe(0);
    expect(cf.liveBinding("demo-runner", "AI")).toBeUndefined();
    expect(cf.liveBinding("demo-runner", "VECTORIZE")).toBeUndefined();

    // Re-installed with --ai on: the next update creates the index before switching.
    const target = await openBundle((await buildFixtureRelease({ version: "1.1.0" })).bundle);
    const outcome = await runUpdate({
      api,
      state: { ...state, ai: true },
      databaseId,
      target,
      previous: async () => bundle,
      migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
      smoke: async () => {},
    });
    expect(outcome.status).toBe("succeeded");
    expect(cf.vectorize.get("demo-records")).toEqual({ dimensions: 384, metric: "cosine" });
    expect(cf.liveBinding("demo-runner", "VECTORIZE")?.index_name).toBe("demo-records");
    expect(
      (await readDeploymentState(api, ACCOUNT, databaseId))?.resources[
        "VECTORIZE_NAME(demo-records)"
      ],
    ).toBe("demo-records");
  });
});

describe("pausing automations with the kill switch", () => {
  const killSwitch = async (api: CloudflareClient, db: string) =>
    (await rows(api, db, `SELECT value FROM core_settings WHERE key = '${KILL_SWITCH_SETTING}'`))[0]
      ?.value ?? null;

  it("is on while migrations run and off again after the smoke check", async () => {
    const { api, state, databaseId, bundle } = await setup();
    const target = await openBundle((await buildFixtureRelease({ version: "1.1.0" })).bundle);
    const seen: Record<string, unknown> = {};
    const outcome = await runUpdate({
      api,
      state,
      databaseId,
      target,
      previous: async () => bundle,
      migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
      automations: killSwitchControl(apiKillSwitchStore(api, ACCOUNT, databaseId)),
      smoke: async () => {
        seen.smoke = await killSwitch(api, databaseId);
      },
      onStep: async (step) => {
        if (step === "migrate" || step === "switch") seen[step] = await killSwitch(api, databaseId);
      },
    });
    expect(outcome.status).toBe("succeeded");
    expect(seen).toEqual({ migrate: "true", switch: "true", smoke: "true" });
    expect(await killSwitch(api, databaseId)).toBe("false");
  });

  it("is resumed after a rollback, and left on if an admin had it on before", async () => {
    const { api, state, databaseId, bundle } = await setup();
    const failing = await openBundle(
      (
        await buildFixtureRelease({
          version: "1.1.0",
          migrations: [["0161_bad.sql", "ALTER TABLE nope ADD x TEXT;"]],
        })
      ).bundle,
    );
    const run = () =>
      runUpdate({
        api,
        state,
        databaseId,
        target: failing,
        previous: async () => bundle,
        migrations: d1ApiMigrations(api, ACCOUNT, databaseId),
        automations: killSwitchControl(apiKillSwitchStore(api, ACCOUNT, databaseId)),
        smoke: async () => {},
      });
    expect((await run()).status).toBe("rolled_back");
    expect(await killSwitch(api, databaseId)).toBe("false");

    await apiKillSwitchStore(api, ACCOUNT, databaseId).write(true);
    expect((await run()).status).toBe("rolled_back");
    expect(await killSwitch(api, databaseId)).toBe("true");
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
