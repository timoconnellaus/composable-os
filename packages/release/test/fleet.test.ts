// A fleet deployment, a host of many clients (stage 66 step 7, ADR 0618): what the deploy engine
// adds, checked against ADR 0615's list ("What a many-client deployment binds"), and that a
// single-client deployment's uploads have none of it.
import { describe, expect, it } from "vitest";
import {
  CloudflareClient,
  type DeploymentState,
  deployWorkers,
  type FleetDeployInput,
  fleetDeploymentNames,
  fleetDurableObjectMigration,
  installRelease,
  neededResources,
  openBundle,
  provisionDeployment,
  renamedPrefix,
} from "../src/index.ts";
import { buildFixtureRelease, FakeCloudflare } from "../src/testing/index.ts";
import { nodeSqliteEngine } from "../src/testing/node-sqlite.ts";

const ACCOUNT = "acc0000000000000000000000000test";
const KEYS: FleetDeployInput = {
  keys: {
    rootKey: "root-key-root-key-root-key-root-key-root-ke",
    secretsPrivateKey: "secrets-key-secrets-key-secrets-key-secret",
    bindingKey: "binding-key-binding-key-binding-key-bindin",
    propsKey: "props-key-props-key-props-key-props-key-pro",
  },
  props: {
    clientDbApp: { caller: "cos-app", proof: "p-app" },
    clientDbRunner: { caller: "cos-runner", proof: "p-runner" },
    runnerCaller: { caller: "cos-app", proof: "p-caller" },
    operatorCaller: { caller: "cos-operator", proof: "p-operator" },
  },
};

function state(over: Partial<DeploymentState> = {}): DeploymentState {
  return {
    version: "1.0.0",
    accountId: ACCOUNT,
    hostname: "demo-app.example.workers.dev",
    hostnameMode: "workers.dev",
    identityProvider: "better-auth",
    channel: "stable",
    gatekeepers: ["demo-gatekeeper-test"],
    workerNames: {},
    vars: {},
    resources: {},
    ...over,
  };
}
const fleet = (environment: "live" | "staging") => ({
  environment,
  callbackHostname:
    environment === "live" ? "callback.fleet.example" : "callback-staging.fleet.example",
  domain: "fleet.example",
  secretsPublicKey: "public-key",
});

async function setup() {
  const cf = new FakeCloudflare({ token: "t", accountId: ACCOUNT, sql: nodeSqliteEngine });
  const api = new CloudflareClient({
    token: "t",
    apiBase: "https://cf.test/client/v4",
    fetch: cf.fetch,
  });
  return { cf, api };
}
type Binding = { type: string; name: string } & Record<string, unknown>;
const bindingsOf = (cf: FakeCloudflare, script: string) => {
  const s = cf.scripts.get(script);
  const live = s?.versions.find((v) => v.id === s.current) ?? s?.versions.at(-1);
  return (live?.metadata.bindings ?? []) as Binding[];
};
const named = (list: Binding[], name: string) => list.find((b) => b.name === name);
const secrets = {
  "demo-app": { BETTER_AUTH_SECRET: "s".repeat(64) },
  "demo-gatekeeper-test": { CLIENT_SECRET: "c" },
};

describe("a fleet deployment", () => {
  it("binds every item of ADR 0615's list, from the engine, on the app and the runner", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    await installRelease({
      api,
      bundle,
      state: state({ fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
    });
    for (const [worker, caller, q] of [
      ["demo-app", "clientDbApp", "demo-app"],
      ["demo-runner", "clientDbRunner", "demo-runner"],
    ] as const) {
      const b = bindingsOf(cf, worker);
      expect(named(b, "REGISTRY")).toMatchObject({ type: "d1" });
      expect(named(b, "COS_HOST_ENVIRONMENT")).toMatchObject({ text: "live" });
      expect(named(b, "COS_CALLBACK_HOSTNAME")).toMatchObject({ text: "callback.fleet.example" });
      expect(named(b, "CLIENT_DB_QUERIES")).toEqual({
        type: "service",
        name: "CLIENT_DB_QUERIES",
        service: "demo-client-db",
        entrypoint: "ClientDbQueries",
        props: KEYS.props[caller],
      });
      expect(named(b, "CLIENT_FANOUT")).toMatchObject({ type: "queue", queue_name: `${q}-fanout` });
      expect(named(b, "CLIENT_PARKING")).toMatchObject({
        type: "queue",
        queue_name: `${q}-parking`,
      });
      expect(named(b, "CLIENT_PARKING_LEDGER")).toMatchObject({
        type: "durable_object_namespace",
        class_name: "ParkingLedger",
      });
      const set = cf.scripts.get(worker)?.secrets;
      for (const key of [
        "COS_ROOT_KEY",
        "COS_SECRETS_PRIVATE_KEY",
        "COS_BINDING_KEY",
        "COS_PROPS_KEY",
      ]) {
        expect(set?.has(key), `${worker} ${key}`).toBe(true);
      }
      expect(cf.scripts.get(worker)?.secrets.get("COS_BINDING_KEY")).not.toBe(
        cf.scripts.get(worker)?.secrets.get("COS_PROPS_KEY"),
      );
      // The ledger's class, added by a migration of the fleet's own after the release's.
      expect(cf.scripts.get(worker)?.migrationTag).toMatch(/(^|\+)fleet$/);
    }
    // The app's binding to the runner carries the props without which callAs refuses.
    expect(named(bindingsOf(cf, "demo-app"), "RUNNER")).toMatchObject({
      service: "demo-runner",
      props: KEYS.props.runnerCaller,
    });
    // cos-client-db holds the props key and its environment, nothing else of the host's.
    const db = cf.scripts.get("demo-client-db");
    expect([...(db?.secrets.keys() ?? [])].sort()).toEqual(["COS_PROPS_KEY"]);
    expect(named(bindingsOf(cf, "demo-client-db"), "COS_HOST_ENVIRONMENT")).toMatchObject({
      text: "live",
    });
    // The operator's Worker: the registry, files, exports, key-value, and the keys to open secrets.
    const op = bindingsOf(cf, "demo-operator");
    for (const name of [
      "REGISTRY",
      "BLOBS",
      "EXPORTS",
      "OAUTH_KV",
      "CLIENT_DB",
      "COS_HOST_ENVIRONMENT",
    ]) {
      expect(named(op, name), name).toBeTruthy();
    }
    // Its one binding to the host (stage 87 step 11): the runner's WorkspaceTransfer, with the
    // props the deploy fixes; never the runner's default entrypoint.
    expect(named(op, "RUNNER_WORKSPACE")).toMatchObject({
      type: "service",
      service: "demo-runner",
      entrypoint: "WorkspaceTransfer",
      props: KEYS.props.operatorCaller,
    });
    expect(
      op.filter((b) => (b as { service?: string }).service === "demo-runner").map((b) => b.name),
    ).toEqual(["RUNNER_WORKSPACE"]);
    expect([...(cf.scripts.get("demo-operator")?.secrets.keys() ?? [])].sort()).toEqual([
      "COS_ROOT_KEY",
      "COS_SECRETS_PRIVATE_KEY",
    ]);
    // Every gatekeeper's BASE_URL is under the one callback address.
    expect(named(bindingsOf(cf, "demo-gatekeeper-test"), "BASE_URL")).toMatchObject({
      text: "https://callback.fleet.example/gatekeeper/test",
    });
    // Queues: the fan-out and parking queues with a batch of one, each with a DLQ, and every DLQ
    // consumed by the Worker of its queue.
    const consumers = new Map(
      [...cf.queues.values()].map((q) => [
        q.name,
        q.consumers.map((c) => ({
          script: c.script_name,
          settings: c.settings,
          dlq: c.dead_letter_queue,
        })),
      ]),
    );
    for (const [queue, script] of [
      ["demo-app-fanout", "demo-app"],
      ["demo-app-parking", "demo-app"],
      ["demo-runner-fanout", "demo-runner"],
      ["demo-runner-parking", "demo-runner"],
    ]) {
      expect(consumers.get(queue as string)).toEqual([
        {
          script,
          settings: { batch_size: 1, max_wait_time_ms: 1000, max_retries: 3 },
          dlq: `${queue}-dlq`,
        },
      ]);
      expect(consumers.get(`${queue}-dlq`)?.[0]?.script).toBe(script);
    }
    expect(consumers.get("demo-automation-events-dlq")?.[0]?.script).toBe("demo-runner");
    // The registry, and the exports bucket that keeps a removed client's export 90 days.
    expect([...cf.d1.values()].map((d) => d.name).sort()).toEqual(["demo", "demo-registry"]);
    expect(cf.r2Lifecycle.get("demo-exports")).toMatchObject({
      rules: [{ deleteObjectsTransition: { condition: { maxAge: 90 * 24 * 60 * 60 } } }],
    });
  });

  it("refuses one value for both keys, and a fleet deploy without its keys", async () => {
    const { api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    const same = { ...KEYS, keys: { ...KEYS.keys, propsKey: KEYS.keys.bindingKey } };
    await expect(
      installRelease({ api, bundle, state: state({ fleet: fleet("live") }), secrets, fleet: same }),
    ).rejects.toThrow(/must differ/);
    await expect(
      installRelease({ api, bundle, state: state({ fleet: fleet("live") }), secrets }),
    ).rejects.toThrow(/needs its keys/);
  });

  it("gives staging its own Workers, registry and queues: nothing shared with live", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    await installRelease({
      api,
      bundle,
      state: state({ fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
    });
    const names = fleetDeploymentNames(bundle.manifest, "staging");
    await installRelease({
      api,
      bundle,
      state: state({
        fleet: fleet("staging"),
        workerNames: names.workers,
        resourceNames: names.resources,
      }),
      secrets,
      fleet: KEYS,
    });
    expect([...cf.d1.values()].map((d) => d.name).sort()).toEqual([
      "demo",
      "demo-registry",
      "demo-registry-staging",
      "demo-staging",
    ]);
    const app = bindingsOf(cf, "demo-app-staging");
    expect(named(app, "COS_HOST_ENVIRONMENT")).toMatchObject({ text: "staging" });
    expect(named(app, "CLIENT_DB_QUERIES")).toMatchObject({ service: "demo-client-db-staging" });
    expect(named(app, "CLIENT_FANOUT")).toMatchObject({ queue_name: "demo-app-fanout-staging" });
    expect(named(app, "RUNNER")).toMatchObject({ service: "demo-runner-staging" });
    // The runner's Workflows exist, by their staging names: uploading the runner makes none.
    expect(cf.workflows.get("demo-automation-staging")).toMatchObject({
      script: "demo-runner-staging",
    });
  });
});

describe("a resource a later release declares, on a fleet (the beta.25 staging upgrade)", () => {
  const databases = [
    { binding: "NOTES_DB", name: "demo-notes" },
    { binding: "DRAFT_DB", name: "demo-draft" },
  ];

  it("is made under staging's name and recorded; the preview copy's database is neither made nor bound", async () => {
    const { cf, api } = await setup();
    const v1 = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    const names = fleetDeploymentNames(v1.manifest, "staging");
    const installed = await installRelease({
      api,
      bundle: v1,
      state: state({
        fleet: fleet("staging"),
        workerNames: names.workers,
        resourceNames: names.resources,
      }),
      secrets,
      fleet: KEYS,
    });
    const v2 = (await buildFixtureRelease({ version: "1.1.0", fleet: true, databases })).bundle;
    const manifest = (await openBundle(v2)).manifest;
    const made = await provisionDeployment(api, manifest, installed.state, { only: "missing" });
    expect(made.resources).toEqual({
      ...installed.state.resources,
      "D1_ID(demo-notes)": expect.any(String),
    });
    expect(made.resourceNames).toEqual({
      ...installed.state.resourceNames,
      "demo-notes": "demo-notes-staging",
    });
    // A second run (a re-run after a failure, or the next upgrade) finds it: nothing new.
    const again = await provisionDeployment(
      api,
      manifest,
      { ...installed.state, ...made },
      { only: "missing" },
    );
    expect(again).toEqual(made);
    expect([...cf.d1.values()].map((d) => d.name).sort()).toEqual([
      "demo-notes-staging",
      "demo-registry-staging",
      "demo-staging",
    ]);
    expect(
      neededResources(manifest, [], { fleet: fleet("staging") }).map((r) => r.name),
    ).not.toContain("demo-draft");
    // A single-client deployment needs both.
    expect(neededResources(manifest, []).map((r) => r.name)).toEqual(
      expect.arrayContaining(["demo-notes", "demo-draft"]),
    );
  });

  it("names a client product's new resource with the prefix its others were given", () => {
    const names = {
      demo: "gym",
      "demo-blobs": "gym-staging-blobs",
      "demo-app-oauth-kv": "gym-staging-app-oauth-kv",
      "demo-automation": "gym-staging-automation",
    };
    expect(renamedPrefix(names)).toEqual({ from: "demo-", to: "gym-staging-" });
    expect(renamedPrefix({})).toBeNull();
    expect(renamedPrefix({ demo: "gym" })).toBeNull();
  });
});

describe("a Workflow a later release adds, on a fleet (issue COS-30)", () => {
  const SYNC = { binding: "SYNC_WORKFLOW", name: "demo-sync", className: "SyncWorkflow" };
  const install = async (api: CloudflareClient, environment: "live" | "staging") => {
    const v1 = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    const names = fleetDeploymentNames(v1.manifest, environment);
    const installed = await installRelease({
      api,
      bundle: v1,
      state: state({
        fleet: fleet(environment),
        workerNames: names.workers,
        ...(environment === "staging" ? { resourceNames: names.resources } : {}),
      }),
      secrets,
      fleet: KEYS,
    });
    return installed.state;
  };
  const v2 = async () =>
    openBundle(
      (await buildFixtureRelease({ version: "1.1.0", fleet: true, workflows: [SYNC] })).bundle,
    );
  /** `cos fleet upgrade`'s upload: provision what the state lacks, then deploy. */
  const upgrade = async (api: CloudflareClient, from: DeploymentState) => {
    const bundle = await v2();
    const made = await provisionDeployment(api, bundle.manifest, from, { only: "missing" });
    const upgraded = { ...from, ...made };
    await deployWorkers({ api, bundle, state: upgraded, secrets: {}, fleet: KEYS });
    return { made, upgraded };
  };

  it("is made and bound as -staging on staging, though live runs one of the release's name; a re-run makes nothing new", async () => {
    const { cf, api } = await setup();
    const live = await install(api, "live");
    const staging = await install(api, "staging");
    // Live upgrades first: it keeps the release's names.
    const liveUp = await upgrade(api, live);
    expect(liveUp.made.resourceNames).toBeUndefined();
    expect(cf.workflows.get("demo-sync")).toEqual({
      className: "SyncWorkflow",
      script: "demo-runner",
    });
    expect(named(bindingsOf(cf, "demo-runner"), "SYNC_WORKFLOW")).toMatchObject({
      workflow_name: "demo-sync",
    });
    // Staging: live's `demo-sync` is another Worker's, so staging's own is made.
    const { made, upgraded } = await upgrade(api, staging);
    expect(made.resourceNames).toEqual({
      ...staging.resourceNames,
      "demo-sync": "demo-sync-staging",
    });
    expect(made.resourceNames).not.toHaveProperty("demo-runner:Workspace");
    expect(cf.workflows.get("demo-sync-staging")).toEqual({
      className: "SyncWorkflow",
      script: "demo-runner-staging",
    });
    expect(cf.workflows.get("demo-sync")).toMatchObject({ script: "demo-runner" });
    expect(named(bindingsOf(cf, "demo-runner-staging"), "SYNC_WORKFLOW")).toMatchObject({
      workflow_name: "demo-sync-staging",
    });
    // A re-run after a failure that left the state unwritten: the same name, nothing new.
    const workflows = [...cf.workflows.keys()].sort();
    const again = await upgrade(api, staging);
    expect(again.made).toEqual(made);
    expect([...cf.workflows.keys()].sort()).toEqual(workflows);
    // And one from the state it wrote: recorded, so never looked up or renamed.
    expect((await upgrade(api, upgraded)).made).toEqual(made);
    const recorded = { ...staging.resourceNames, "demo-sync": "demo-sync-kept" };
    const kept = await upgrade(api, { ...staging, resourceNames: recorded });
    expect(kept.made.resourceNames).toEqual(recorded);
  });

  it("one staging already runs under the release's name (an upgrade before this fix) is kept and recorded", async () => {
    const { cf, api } = await setup();
    const staging = await install(api, "staging");
    // The upgrade before this fix: deployed with no name for it, so made as `demo-sync`.
    await deployWorkers({ api, bundle: await v2(), state: staging, secrets: {}, fleet: KEYS });
    expect(cf.workflows.get("demo-sync")).toMatchObject({ script: "demo-runner-staging" });
    const { made, upgraded } = await upgrade(api, staging);
    expect(made.resourceNames).toEqual({ ...staging.resourceNames, "demo-sync": "demo-sync" });
    expect(cf.workflows.has("demo-sync-staging")).toBe(false);
    expect(named(bindingsOf(cf, "demo-runner-staging"), "SYNC_WORKFLOW")).toMatchObject({
      workflow_name: "demo-sync",
    });
    // Later upgrades keep it.
    expect((await upgrade(api, upgraded)).made.resourceNames).toEqual(made.resourceNames);
    expect(cf.workflows.has("demo-sync-staging")).toBe(false);
  });
});

describe("email sending on a fleet (issue #529)", () => {
  it("takes each client's own sender domains: SENDER_DOMAINS_PER_CLIENT on a fleet's, not on a single client's", async () => {
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true, clientGatekeepers: true }))
        .bundle,
    );
    const withEmail = { gatekeepers: ["demo-gatekeeper-email-send", "demo-gatekeeper-test"] };
    const fleetSide = await setup();
    await installRelease({
      api: fleetSide.api,
      bundle,
      state: state({ ...withEmail, fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
    });
    expect(
      named(bindingsOf(fleetSide.cf, "demo-gatekeeper-email-send"), "SENDER_DOMAINS_PER_CLIENT"),
    ).toMatchObject({
      type: "plain_text",
      text: "true",
    });
    const single = await setup();
    await installRelease({ api: single.api, bundle, state: state(withEmail), secrets });
    expect(
      named(bindingsOf(single.cf, "demo-gatekeeper-email-send"), "SENDER_DOMAINS_PER_CLIENT")?.text,
    ).not.toBe("true");
  });
});

describe('INTERNAL_DOMAINS on a fleet (ADR 0618, "A fleet\'s gatekeepers")', () => {
  it("is always empty on a fleet's email-send gatekeeper, whatever a state var says; a single client keeps its own", async () => {
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true, clientGatekeepers: true }))
        .bundle,
    );
    const over = {
      gatekeepers: ["demo-gatekeeper-email-send", "demo-gatekeeper-test"],
      vars: { "demo-gatekeeper-email-send": { INTERNAL_DOMAINS: "gym-a.example" } },
    };
    const fleetSide = await setup();
    await installRelease({
      api: fleetSide.api,
      bundle,
      state: state({ ...over, fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
    });
    const onFleet = bindingsOf(fleetSide.cf, "demo-gatekeeper-email-send").filter(
      (b) => b.name === "INTERNAL_DOMAINS",
    );
    expect(onFleet).toEqual([{ type: "plain_text", name: "INTERNAL_DOMAINS", text: "" }]);
    const single = await setup();
    await installRelease({ api: single.api, bundle, state: state(over), secrets });
    expect(
      named(bindingsOf(single.cf, "demo-gatekeeper-email-send"), "INTERNAL_DOMAINS")?.text,
    ).toBe("gym-a.example");
  });
});

describe("an imported client's videos", () => {
  it("have their creator read: its stamp, null for none, undefined when the account has no such video", async () => {
    const { cf, api } = await setup();
    const held = "c".repeat(32);
    const stamped = "e".repeat(32);
    cf.streamCreators.set(held, null);
    cf.streamCreators.set(stamped, "live:gym-a");
    expect(await api.streamVideoCreator(ACCOUNT, held)).toBeNull();
    expect(await api.streamVideoCreator(ACCOUNT, stamped)).toBe("live:gym-a");
    expect(await api.streamVideoCreator(ACCOUNT, "d".repeat(32))).toBeUndefined();
    await expect(api.streamVideoCreator(ACCOUNT, "../x")).rejects.toThrow(/Stream/);
  });
});

describe("a single-client deployment", () => {
  it("deploys no fleet Worker and binds nothing of a fleet's, from a release that carries them", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    await installRelease({ api, bundle, state: state(), secrets });
    expect([...cf.scripts.keys()].sort()).toEqual([
      "demo-app",
      "demo-gatekeeper-test",
      "demo-runner",
    ]);
    const names = [...bindingsOf(cf, "demo-app"), ...bindingsOf(cf, "demo-runner")].map(
      (b) => b.name,
    );
    for (const fleetName of [
      "REGISTRY",
      "CLIENT_DB_QUERIES",
      "CLIENT_FANOUT",
      "CLIENT_PARKING",
      "CLIENT_PARKING_LEDGER",
      "COS_HOST_ENVIRONMENT",
      "COS_ROOT_KEY",
      "COS_BINDING_KEY",
    ]) {
      expect(names).not.toContain(fleetName);
    }
    expect(named(bindingsOf(cf, "demo-app"), "RUNNER")?.props).toBeUndefined();
    expect([...cf.d1.values()].map((d) => d.name)).toEqual(["demo"]);
  });
});

describe("a fleet's Durable Object migrations", () => {
  const history = [
    { tag: "v1", new_sqlite_classes: ["A"] },
    { tag: "v2", new_sqlite_classes: ["B"] },
  ];
  it("adds the ledger's class once, after the release's steps, and follows the release after", () => {
    expect(fleetDurableObjectMigration(history, undefined)).toEqual({
      new_tag: "v2+fleet",
      steps: [
        { new_sqlite_classes: ["A"] },
        { new_sqlite_classes: ["B"] },
        { new_sqlite_classes: ["ParkingLedger"] },
      ],
    });
    // A single-client Worker becoming a fleet's: the ledger only.
    expect(fleetDurableObjectMigration(history, "v2")).toEqual({
      old_tag: "v2",
      new_tag: "v2+fleet",
      steps: [{ new_sqlite_classes: ["ParkingLedger"] }],
    });
    expect(fleetDurableObjectMigration(history, "v2+fleet")).toBeUndefined();
    // A later release's step, after the fleet's.
    expect(
      fleetDurableObjectMigration(
        [...history, { tag: "v3", new_sqlite_classes: ["C"] }],
        "v2+fleet",
      ),
    ).toEqual({ old_tag: "v2+fleet", new_tag: "v3+fleet", steps: [{ new_sqlite_classes: ["C"] }] });
    expect(() => fleetDurableObjectMigration(history, "v9+fleet")).toThrow(/not in this release/);
    // A Worker whose release has no Durable Object steps: the fleet's alone, tagged `fleet`.
    expect(fleetDurableObjectMigration([], undefined)).toEqual({
      new_tag: "fleet",
      steps: [{ new_sqlite_classes: ["ParkingLedger"] }],
    });
    expect(fleetDurableObjectMigration([], "fleet")).toBeUndefined();
    expect(fleetDurableObjectMigration(history, "fleet")?.new_tag).toBe("v2+fleet");
  });
});

// Stage 87 step 4 (ADR 1092): the checks sandbox on a fleet. cos-checks is a fleet Worker with a
// container; the engine makes its container application with the release's image from the
// account's registry, ties it to the Worker's Durable Object namespace, and binds the runner to
// it. An upgrade of a fleet installed before it provisions it; a later release rolls it forward.
describe("the checks sandbox on a fleet", () => {
  const IMAGE = (tag: string) => `registry.cloudflare.com/${ACCOUNT}/demo-checks:${tag}`;

  it("makes the container application and binds the runner to cos-checks", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true, checks: true })).bundle,
    );
    await installRelease({
      api,
      bundle,
      state: state({ fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
    });
    expect(cf.scripts.get("demo-checks")?.versions.at(-1)?.metadata.containers).toEqual([
      { class_name: "ChecksContainer" },
    ]);
    const apps = [...cf.containerApplications.values()];
    expect(apps).toEqual([
      {
        id: "app-1",
        name: "demo-checks-checkscontainer",
        configuration: { image: IMAGE("1.0.0"), instance_type: "standard-1" },
        max_instances: 20,
        durable_objects: { namespace_id: "ns-demo-checks-ChecksContainer" },
        rollouts: [],
      },
    ]);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toEqual({
      type: "service",
      name: "CHECKS_SANDBOX",
      service: "demo-checks",
    });
    // Only the runner sends checks: the app has no binding to the sandbox.
    expect(named(bindingsOf(cf, "demo-app"), "CHECKS_SANDBOX")).toBeUndefined();
  });

  it("provisions it on an upgrade of a fleet installed without it, then rolls a new image out", async () => {
    const { cf, api } = await setup();
    const first = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true })).bundle,
    );
    const installed = await installRelease({
      api,
      bundle: first,
      state: state({ fleet: fleet("staging") }),
      secrets,
      fleet: KEYS,
    });
    expect(cf.scripts.has("demo-checks")).toBe(false);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();

    // The upgrade, as cos fleet upgrade runs it: what is missing provisioned, then the Workers.
    const upgrade = async (version: string) => {
      const bundle = await openBundle(
        (await buildFixtureRelease({ version, fleet: true, checks: true })).bundle,
      );
      const provisioned = await provisionDeployment(api, bundle.manifest, installed.state, {
        only: "missing",
      });
      const st = { ...installed.state, version, resources: provisioned.resources };
      await deployWorkers({ api, bundle, state: st, secrets, fleet: KEYS });
    };
    await upgrade("1.1.0");
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toMatchObject({
      service: "demo-checks",
    });
    const made = [...cf.containerApplications.values()];
    expect(made.map((a) => [a.name, a.configuration.image, a.rollouts])).toEqual([
      ["demo-checks-checkscontainer", IMAGE("1.1.0"), []],
    ]);

    // The next release: the same application, its new image rolled out to every container.
    await upgrade("1.2.0");
    const after = [...cf.containerApplications.values()];
    expect(after.map((a) => [a.id, a.configuration.image, a.rollouts])).toEqual([
      ["app-1", IMAGE("1.2.0"), [{ image: IMAGE("1.2.0") }]],
    ]);
    // Deployed again unchanged: nothing made, nothing rolled out.
    await upgrade("1.2.0");
    expect([...cf.containerApplications.values()][0]?.rollouts).toHaveLength(1);
  });

  // Without the image or the permission, a fleet degrades: cos-checks runs no container, the
  // runner is not bound to it (Build says the tests did not run) and one line says what to set
  // up. A later upgrade with both adds the application and the binding.
  const release = async (version: string, over: { checksImagePushed?: boolean } = {}) =>
    openBundle((await buildFixtureRelease({ version, fleet: true, checks: true, ...over })).bundle);
  const upgradeTo = async (
    api: Parameters<typeof deployWorkers>[0]["api"],
    installed: Awaited<ReturnType<typeof installRelease>>,
    bundle: Awaited<ReturnType<typeof openBundle>>,
    log: (line: string) => void = () => {},
  ) => {
    const provisioned = await provisionDeployment(api, bundle.manifest, installed.state, {
      only: "missing",
    });
    const st = {
      ...installed.state,
      version: bundle.manifest.version,
      resources: provisioned.resources,
    };
    await deployWorkers({ api, bundle, state: st, secrets, fleet: KEYS, log });
  };

  it("without the release's image, makes no application and no binding, then adds both when a later release has it", async () => {
    const { cf, api } = await setup();
    const lines: string[] = [];
    const installed = await installRelease({
      api,
      bundle: await release("1.0.0", { checksImagePushed: false }),
      state: state({ fleet: fleet("staging") }),
      secrets,
      fleet: KEYS,
      log: (line) => lines.push(line),
    });
    // cos-checks is deployed, as a plain Worker: no container, no application, nothing bound.
    expect(cf.scripts.get("demo-checks")?.versions.at(-1)?.metadata.containers).toBeUndefined();
    expect(cf.containerApplications.size).toBe(0);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();
    const said = lines.filter((l) =>
      l.includes("demo-checks: this release has no container image"),
    );
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("checks-image environment");

    await upgradeTo(api, installed, await release("1.1.0"));
    expect([...cf.containerApplications.values()].map((a) => a.configuration.image)).toEqual([
      IMAGE("1.1.0"),
    ]);
    expect(cf.scripts.get("demo-checks")?.versions.at(-1)?.metadata.containers).toEqual([
      { class_name: "ChecksContainer" },
    ]);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toMatchObject({
      service: "demo-checks",
    });
  });

  it("when the token may not use Containers (403 listing), deploys without them, then adds them once it may", async () => {
    const { cf, api } = await setup();
    cf.containersRefused = "all";
    const lines: string[] = [];
    const installed = await installRelease({
      api,
      bundle: await release("1.0.0"),
      state: state({ fleet: fleet("staging") }),
      secrets,
      fleet: KEYS,
      log: (line) => lines.push(line),
    });
    expect(cf.scripts.get("demo-checks")?.versions.at(-1)?.metadata.containers).toBeUndefined();
    expect(cf.containerApplications.size).toBe(0);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();
    const said = lines.filter((l) => l.includes("demo-checks: the token may not use Containers"));
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("HTTP 403");
    expect(said[0]).toContain("Containers: Edit");

    cf.containersRefused = undefined;
    await upgradeTo(api, installed, await release("1.1.0"));
    expect(cf.containerApplications.size).toBe(1);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toMatchObject({
      service: "demo-checks",
    });
  });

  it("when making the application is refused (403), leaves the runner unbound", async () => {
    const { cf, api } = await setup();
    cf.containersRefused = "create";
    const lines: string[] = [];
    await installRelease({
      api,
      bundle: await release("1.0.0"),
      state: state({ fleet: fleet("live") }),
      secrets,
      fleet: KEYS,
      log: (line) => lines.push(line),
    });
    expect(cf.scripts.has("demo-checks")).toBe(true);
    expect(cf.containerApplications.size).toBe(0);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();
    expect(lines.filter((l) => l.includes("the token may not use Containers"))).toHaveLength(1);
  });

  it("still fails the deploy on any other Containers error", async () => {
    const { cf, api } = await setup();
    // An application of that name tied to another namespace: not a refusal for permission.
    cf.containerApplications.set("app-x", {
      id: "app-x",
      name: "demo-checks-checkscontainer",
      configuration: { image: IMAGE("0.9.0"), instance_type: "standard-1" },
      max_instances: 20,
      durable_objects: { namespace_id: "ns-elsewhere" },
      rollouts: [],
    });
    await expect(
      installRelease({
        api,
        bundle: await release("1.0.0"),
        state: state({ fleet: fleet("live") }),
        secrets,
        fleet: KEYS,
      }),
    ).rejects.toThrow(/another Durable Object namespace/);
  });

  it("leaves a single-client deployment without cos-checks or the binding", async () => {
    const { cf, api } = await setup();
    const bundle = await openBundle(
      (await buildFixtureRelease({ version: "1.0.0", fleet: true, checks: true })).bundle,
    );
    await installRelease({ api, bundle, state: state(), secrets });
    expect(cf.scripts.has("demo-checks")).toBe(false);
    expect(cf.containerApplications.size).toBe(0);
    expect(named(bindingsOf(cf, "demo-runner"), "CHECKS_SANDBOX")).toBeUndefined();
  });
});
